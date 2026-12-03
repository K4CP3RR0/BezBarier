"use client";

import { PlaceField } from "@/components/map/place-field";
import { parsePoint, type Point } from "@/lib/walking-route";
import { RoutePlanner } from "@/components/map/route-planner";
import { StatusLine } from "@/components/ui/status-line";
import { RequireAuth } from "@/require-auth";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import {
  createBarrier,
  createVerification,
  createVoiceNote,
  getCategories,
  getNearbyBarriers,
  uploadFile,
  type BarrierCategory,
  type BarrierNearby,
  type VerificationAction,
} from "@/lib/api";

export function BarrierExplorer({ listOnly = false }: { listOnly?: boolean }) {
  return (
    <Suspense
      fallback={
        <p
          className="px-6 py-16 text-sm text-muted-foreground"
          role="status"
          aria-busy="true"
        >
          Sprawdzam sesję…
        </p>
      }
    >
      <RequireAuth next={listOnly ? "/bariery" : "/mapa"}>
        <MapaContent listOnly={listOnly} />
      </RequireAuth>
    </Suspense>
  );
}

function MapaContent({ listOnly }: { listOnly: boolean }) {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [barriers, setBarriers] = useState<BarrierNearby[]>([]);
  const [categories, setCategories] = useState<BarrierCategory[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [center, setCenter] = useState({ lat: 53.1235, lng: 18.0084 });
  const currentArea = useRef(center);
  const [areaInput, setAreaInput] = useState("");
  const [reportInput, setReportInput] = useState("");
  const [reportPoint, setReportPoint] = useState<Point | null>(null);
  const [actionMessage, setActionMessage] = useState("");

  const [categoryCode, setCategoryCode] = useState("");
  const [description, setDescription] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportMessage, setReportMessage] = useState<string | null>(null);
  const [reportFailed, setReportFailed] = useState(false);

  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [photoBusyId, setPhotoBusyId] = useState<string | null>(null);
  const [voiceBusyId, setVoiceBusyId] = useState<string | null>(null);
  const [voiceTextById, setVoiceTextById] = useState<Record<string, string>>(
    {},
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  async function refreshBarriers(lat: number, lng: number) {
    const rows = await getNearbyBarriers(lat, lng, 1000);
    if (currentArea.current.lat === lat && currentArea.current.lng === lng)
      setBarriers(rows);
  }

  useEffect(() => {
    getCategories()
      .then((rows) => {
        setCategories(rows);
        if (rows[0]) setCategoryCode(rows[0].code);
      })
      .catch(() => {
        setReportFailed(true);
        setReportMessage("Nie udało się wczytać kategorii zgłoszeń.");
      });
  }, []);

  useEffect(() => {
    let active = true;
    getNearbyBarriers(center.lat, center.lng, 1000)
      .then((rows) => {
        if (active) setBarriers(rows);
      })
      .catch(() => {
        if (active)
          setError("Nie udało się pobrać barier. Wybierz obszar ponownie.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [center]);

  function selectArea(lat: number, lng: number) {
    setError(null);
    setLoading(true);
    currentArea.current = { lat, lng };
    setCenter(currentArea.current);
  }

  function locate() {
    setActionMessage("Ustalam lokalizację…");
    if (!navigator.geolocation) {
      setActionMessage(
        "Geolokalizacja niedostępna. Wpisz współrzędne albo wybierz centrum Bydgoszczy.",
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords: position }) => {
        const { latitude: lat, longitude: lng } = position;
        setCoords({ lat, lng });
        selectArea(lat, lng);
        setActionMessage("Ustawiono Twoją lokalizację.");
      },
      () => {
        setActionMessage(
          "Nie udało się ustalić lokalizacji. Wpisz współrzędne albo wybierz centrum Bydgoszczy.",
        );
      },
      { timeout: 10000 },
    );
  }

  async function onReport(e: React.FormEvent) {
    e.preventDefault();
    setReportMessage(null);
    setReportFailed(false);
    if (!session?.user) {
      setReportFailed(true);
      setReportMessage("Zaloguj się, żeby zgłosić barierę.");
      return;
    }
    const point = reportInput ? reportPoint : coords;
    if (!point) {
      setReportFailed(true);
      setReportMessage("Podaj prawidłowe współrzędne miejsca zgłoszenia.");
      return;
    }
    if (!categoryCode || description.trim().length < 3) {
      setReportFailed(true);
      setReportMessage("Wybierz kategorię i wpisz opis (min. 3 znaki).");
      return;
    }

    setReportBusy(true);
    try {
      await createBarrier({
        categoryCode,
        description: description.trim(),
        lat: point.lat,
        lng: point.lng,
        source: "MANUAL",
      });
      setDescription("");
      setReportFailed(false);
      setReportMessage("Zgłoszenie zapisane.");
      await refreshBarriers(center.lat, center.lng);
    } catch (err) {
      setReportFailed(true);
      setReportMessage(
        err instanceof Error ? err.message : "Nie udało się zgłosić bariery",
      );
    } finally {
      setReportBusy(false);
    }
  }

  async function onVerify(barrierId: string, action: VerificationAction) {
    if (!session?.user) {
      setError("Zaloguj się, żeby weryfikować bariery.");
      return;
    }

    setActionBusyId(`${barrierId}:${action}`);
    setError(null);
    try {
      await createVerification(barrierId, { action });
      setActionMessage("Zapisano weryfikację.");
      await refreshBarriers(center.lat, center.lng);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Nie udało się zapisać weryfikacji",
      );
    } finally {
      setActionBusyId(null);
    }
  }

  async function onPhotoConfirm(
    barrierId: string,
    file: File | null | undefined,
  ) {
    if (!file || !session?.user) return;
    setPhotoBusyId(barrierId);
    setError(null);
    try {
      const { key } = await uploadFile(file, "photo");
      await createVerification(barrierId, {
        action: "CONFIRM",
        photoStorageKey: key,
        note: "Potwierdzenie ze zdjęciem",
      });
      await refreshBarriers(center.lat, center.lng);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Upload/potwierdzenie nieudane",
      );
    } finally {
      setPhotoBusyId(null);
    }
  }

  async function onVoiceNote(barrier: BarrierNearby) {
    const barrierId = barrier.id;
    const point = { lat: Number(barrier.lat), lng: Number(barrier.lng) };
    if (!session?.user) return;
    const text = (voiceTextById[barrierId] ?? "").trim();
    if (text.length < 1) {
      setError("Wpisz treść notatki głosowej (transkrypcja).");
      return;
    }

    setVoiceBusyId(barrierId);
    setError(null);
    try {
      await createVoiceNote(barrierId, {
        transcriptionText: text,
        lat: point.lat,
        lng: point.lng,
      });
      setVoiceTextById((prev) => ({ ...prev, [barrierId]: "" }));
      setActionMessage("Zapisano notatkę.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Nie udało się dodać voice note",
      );
    } finally {
      setVoiceBusyId(null);
    }
  }

  return (
    <main className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-6 py-10">
      <a
        href="#lista-barier"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:underline"
      >
        Przejdź do listy barier
      </a>
      <div className="flex items-center justify-between gap-4">
        <Link href="/" className="font-heading text-lg font-semibold">
          BezBarier — strona główna
        </Link>
        <div className="flex items-center gap-2">
          {session?.user ? (
            <>
              <Link
                href="/profil"
                className="min-h-11 inline-flex items-center text-sm text-foreground underline underline-offset-4"
              >
                Profil ({session.user.email})
              </Link>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  await authClient.signOut();
                  router.replace("/logowanie");
                }}
              >
                Wyloguj
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <h1 className="mt-10 font-heading text-3xl font-semibold tracking-tight">
        {listOnly ? "Lista barier" : "Mapa i bariery w okolicy"}
      </h1>
      <nav className="mt-3 flex flex-wrap gap-4" aria-label="Widok barier">
        <Link
          className="min-h-11 inline-flex items-center underline"
          href={listOnly ? "/mapa" : "/bariery"}
        >
          {listOnly ? "Otwórz mapę" : "Otwórz listę bez mapy"}
        </Link>
        <a className="min-h-11 inline-flex items-center underline" href="#lista-barier">
          Przejdź do wyników
        </a>
        <a className="min-h-11 inline-flex items-center underline" href="#zgloszenie">
          Przejdź do zgłoszenia
        </a>
      </nav>
      <section className="mt-6 space-y-3" aria-labelledby="area-heading">
        <h2 id="area-heading" className="font-heading text-xl font-semibold">
          Obszar listy
        </h2>
        <PlaceField
          label="Adres, miejsce lub współrzędne obszaru"
          value={areaInput}
          onChange={setAreaInput}
          onSelect={(place) => {
            setAreaInput(place.label);
            selectArea(place.lat, place.lng);
          }}
        />
        <p id="area-hint" className="text-sm text-muted-foreground">
          Wpisz szerokość i długość, np. 53.1235, 18.0084. Zasięg listy to 1 km.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={locate}>
            Użyj mojej lokalizacji
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const point = parsePoint(areaInput);
              if (point) selectArea(point.lat, point.lng);
              else setActionMessage("Podaj prawidłowe współrzędne obszaru.");
            }}
          >
            Pokaż bariery dla współrzędnych
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => selectArea(53.1235, 18.0084)}
          >
            Centrum Bydgoszczy
          </Button>
        </div>
        <p className="text-sm">
          Środek obszaru: {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
        </p>
        <p role="status" className="text-sm">
          {actionMessage}
        </p>
      </section>
      {!listOnly && (
        <div className="mt-6">
          <RoutePlanner
            position={coords}
            barriers={barriers}
            onSelect={setSelectedId}
          />
        </div>
      )}

      <section
        id="zgloszenie"
        tabIndex={-1}
        aria-labelledby="report-heading"
        className="mt-8 border-t border-border/80 pt-6"
      >
        <h2 id="report-heading" className="font-heading text-xl font-semibold">
          Zgłoś barierę
        </h2>
        {!session?.user ? (
          <p className="mt-2 text-sm text-muted-foreground">
            <Link href="/logowanie" className="underline underline-offset-4">
              Zaloguj się
            </Link>
            , aby wysłać zgłoszenie (POST + cookie sesji).
          </p>
        ) : (
          <form
            onSubmit={onReport}
            aria-busy={reportBusy}
            className="mt-4 flex flex-col gap-3"
          >
            <PlaceField
              label="Lokalizacja bariery"
              value={reportInput}
              onChange={(value) => {
                setReportInput(value);
                setReportPoint(parsePoint(value));
              }}
              onSelect={(place) => {
                setReportInput(place.label);
                setReportPoint(place);
              }}
            />
            <p
              id="report-position-hint"
              className="text-sm text-muted-foreground"
            >
              {coords
                ? "Wybierz adres lub wpisz współrzędne. Puste pole użyje Twojej lokalizacji."
                : "Wybierz adres, wpisz np. 53.1235, 18.0084 albo pobierz swoją lokalizację powyżej."}
            </p>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Kategoria
              <select
                className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base"
                value={categoryCode}
                onChange={(e) => setCategoryCode(e.target.value)}
                required
              >
                {categories.length === 0 ? (
                  <option value="">Brak dostępnych kategorii</option>
                ) : (
                  categories.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Opis
              <textarea
                className="min-h-24 rounded-md border border-input bg-background px-3 py-2 text-base"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                minLength={3}
                required
                aria-describedby="report-description-hint"
                placeholder="Np. schody bez podjazdu przy wejściu"
              />
              <span
                id="report-description-hint"
                className="text-xs font-normal text-muted-foreground"
              >
                Minimum 3 znaki.
              </span>
            </label>
            {reportMessage ? (
              <p
                className={
                  reportFailed
                    ? "text-sm text-destructive"
                    : "text-sm text-muted-foreground"
                }
                role={reportFailed ? "alert" : "status"}
                aria-live={reportFailed ? "assertive" : "polite"}
              >
                {reportMessage}
              </p>
            ) : null}
            <Button
              type="submit"
              size="lg"
              disabled={reportBusy || categories.length === 0}
              className="w-full sm:w-auto"
            >
              {reportBusy ? "Wysyłanie…" : "Wyślij zgłoszenie"}
            </Button>
          </form>
        )}
      </section>

      <section
        id="lista-barier"
        tabIndex={-1}
        aria-labelledby="barrier-list-heading"
        className="mt-8"
      >
        <h2
          id="barrier-list-heading"
          className="mb-3 font-heading text-xl font-semibold"
        >
          Lista barier
        </h2>
        <StatusLine
          loading={loading}
          error={error}
          empty={
            !loading && !error && barriers.length === 0
              ? "Brak zgłoszonych barier w promieniu 1 km."
              : null
          }
        />
        {!loading && barriers.length > 0 ? (
          <p className="sr-only" role="status">
            Znaleziono {barriers.length}{" "}
            {barriers.length === 1 ? "barierę" : "barier"} w okolicy.
          </p>
        ) : null}
      </section>

      {!loading && barriers.length > 0 ? (
        <ul className="mt-8 flex flex-col gap-8" aria-label="Wyniki barier">
          {barriers.map((b) => (
            <li
              id={`barrier-${b.id}`}
              key={b.id}
              className={`border-t border-border/80 pt-4 ${
                selectedId === b.id ? "bg-secondary/40 px-3" : ""
              }`}
            >
              <details open={selectedId === b.id || undefined}>
                <summary className="min-h-11 cursor-pointer font-heading text-lg font-semibold">
                  {b.category_name} · {b.status_name}
                </summary>
                <p className="mt-1 text-sm text-muted-foreground">
                  {b.description}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {b.status_name} · {Number(b.lat).toFixed(5)},{" "}
                  {Number(b.lng).toFixed(5)}
                </p>

                {session?.user ? (
                  <div className="mt-3 flex flex-col gap-3">
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          ["CONFIRM", "Potwierdź"],
                          ["DENY", "Odrzuć"],
                          ["RESOLVED", "Usunięta"],
                        ] as const
                      ).map(([action, label]) => (
                        <Button
                          key={action}
                          type="button"
                          size="sm"
                          variant={action === "DENY" ? "outline" : "default"}
                          disabled={actionBusyId === `${b.id}:${action}`}
                          onClick={() => onVerify(b.id, action)}
                        >
                          {actionBusyId === `${b.id}:${action}` ? "…" : label}
                        </Button>
                      ))}
                    </div>

                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Potwierdź ze zdjęciem
                      <input
                        type="file"
                        accept="image/*"
                        disabled={photoBusyId === b.id}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          void onPhotoConfirm(b.id, file);
                        }}
                      />
                      {photoBusyId === b.id ? "Wysyłanie zdjęcia…" : null}
                    </label>

                    <div className="flex flex-col gap-2">
                      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                        Treść notatki
                        <input
                          className="rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                          value={voiceTextById[b.id] ?? ""}
                          onChange={(e) =>
                            setVoiceTextById((prev) => ({
                              ...prev,
                              [b.id]: e.target.value,
                            }))
                          }
                          placeholder="Tekst z rozpoznania mowy"
                        />
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={voiceBusyId === b.id}
                        onClick={() => onVoiceNote(b)}
                      >
                        {voiceBusyId === b.id
                          ? "Zapisywanie…"
                          : "Dodaj notatkę"}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </details>
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}
