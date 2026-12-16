"use client";

import { BarrierNavigationAlert } from "@/components/map/barrier-navigation-alert";
import { PlaceField } from "@/components/map/place-field";
import { BarriersMapDynamic } from "@/components/map/barriers-map-dynamic";
import { RoutePlannerForm } from "@/components/map/route-planner-form";
import { useBarrierProximity } from "@/components/map/use-barrier-proximity";
import { useRoutePlanner } from "@/components/map/use-route-planner";
import { StatusLine } from "@/components/ui/status-line";
import { RequireAuth } from "@/require-auth";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { barriersNearRoute } from "@/lib/route-proximity";
import { parsePoint, type Point } from "@/lib/walking-route";
import {
  createBarrier,
  createVerification,
  createVoiceNote,
  getCategories,
  getMyRoles,
  getNearbyBarriers,
  uploadFile,
  type BarrierCategory,
  type BarrierNearby,
  type MyRole,
  type VerificationAction,
} from "@/lib/api";
import { MapSearchBar } from "@/components/map/map-search-bar";
import {
  ChevronUp,
  LocateFixed,
  List,
  MapPinned,
  Navigation,
  Plus,
  UserRound,
  X,
} from "lucide-react";
import { SkipLink } from "@/components/skip-link";

type SheetTab = "route" | "list" | "report";
type SheetMode = SheetTab | "detail";

const BYDGOSZCZ = { lat: 53.1235, lng: 18.0084 };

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
  const [coords, setCoords] = useState<Point | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [center, setCenter] = useState(BYDGOSZCZ);
  const currentArea = useRef(center);
  const [areaInput, setAreaInput] = useState("");
  const [reportInput, setReportInput] = useState("");
  const [reportPoint, setReportPoint] = useState<Point | null>(null);
  const [reportPick, setReportPick] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [gpsMessage, setGpsMessage] = useState("");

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
  const [proximityDetail, setProximityDetail] = useState<BarrierNearby | null>(
    null,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetMode>("route");
  /** Yanosik-style: map first, panel collapsed until needed */
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [mapFocusKey, setMapFocusKey] = useState(0);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [searchPlace, setSearchPlace] = useState<
    (Point & { label: string }) | null
  >(null);
  const sheetDrag = useRef<{ y: number; expanded: boolean } | null>(null);
  const sheetDragMoved = useRef(false);
  const didAutoLocate = useRef(false);
  const mapViewRef = useRef<Point>(BYDGOSZCZ);
  const userId = session?.user.id;
  const [assignment, setAssignment] = useState<{
    userId: string;
    roles: MyRole[];
  }>();
  const myRoles =
    assignment?.userId === userId ? (assignment?.roles ?? []) : [];
  const canAdmin = myRoles.some((role) => role.code === "ADMIN");
  const canModerate = myRoles.some((role) => role.code === "VOLUNTEER");
  const primaryRoleCode = myRoles.find((role) => role.isPrimary)?.code ?? null;

  const planner = useRoutePlanner(coords, primaryRoleCode);
  const proximity = useBarrierProximity(
    listOnly ? null : (session?.user.id ?? null),
    planner.route,
    !sheetExpanded && !planner.picking && !reportPick && !searchPlace,
  );
  const nearRoute = useMemo(
    () => barriersNearRoute(barriers, planner.route, 45),
    [barriers, planner.route],
  );
  const selected =
    barriers.find((b) => b.id === selectedId) ??
    (proximityDetail?.id === selectedId ? proximityDetail : null);
  const listedBarriers = useMemo(() => {
    if (!pendingOnly) return barriers;
    return barriers.filter((b) => b.status_code === "REPORTED");
  }, [barriers, pendingOnly]);

  async function refreshBarriers(lat: number, lng: number) {
    const rows = await getNearbyBarriers(lat, lng, 1000);
    if (currentArea.current.lat === lat && currentArea.current.lng === lng) {
      setBarriers(rows);
    }
  }

  useEffect(() => {
    if (!userId) return;
    let active = true;
    getMyRoles()
      .then((roles) => {
        if (active) setAssignment({ userId, roles });
      })
      .catch(() => {
        if (active) setAssignment({ userId, roles: [] });
      });
    return () => {
      active = false;
    };
  }, [userId]);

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

  // One-shot GPS on map enter (skip list-only)
  useEffect(() => {
    if (listOnly || didAutoLocate.current) return;
    didAutoLocate.current = true;
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords: position }) => {
        const point = {
          lat: position.latitude,
          lng: position.longitude,
        };
        setCoords(point);
        setError(null);
        setLoading(true);
        currentArea.current = point;
        setCenter(point);
        setMapFocusKey((n) => n + 1);
        setGpsMessage("Ustawiono Twoją lokalizację.");
      },
      () => {
        /* keep Bydgoszcz default — user can tap GPS FAB */
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [listOnly]);

  function onSheetPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    sheetDragMoved.current = false;
    sheetDrag.current = { y: e.clientY, expanded: sheetExpanded };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onSheetPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    const drag = sheetDrag.current;
    if (!drag) return;
    if (Math.abs(e.clientY - drag.y) > 12) sheetDragMoved.current = true;
  }

  function onSheetPointerUp(e: React.PointerEvent<HTMLButtonElement>) {
    const drag = sheetDrag.current;
    sheetDrag.current = null;
    if (!drag) return;
    const dy = e.clientY - drag.y;
    if (dy < -48) setSheetExpanded(true);
    else if (dy > 48) setSheetExpanded(false);
  }

  useEffect(() => {
    let active = true;
    getNearbyBarriers(center.lat, center.lng, 1000)
      .then((rows) => {
        if (active) setBarriers(rows);
      })
      .catch(() => {
        if (active) {
          setError("Nie udało się pobrać barier. Wybierz obszar ponownie.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [center]);

  const picking = planner.picking;
  const setPicking = planner.setPicking;

  // Transient toasts (GPS / success) — auto hide; errors stay until next action
  useEffect(() => {
    if (!gpsMessage && !actionMessage) return;
    const t = window.setTimeout(() => {
      setGpsMessage("");
      setActionMessage("");
    }, 3200);
    return () => window.clearTimeout(t);
  }, [gpsMessage, actionMessage]);

  // After a route is planned — show the map, hide the planner drawer
  const lastRouteRef = useRef<typeof planner.route>(null);
  useEffect(() => {
    if (listOnly) return;
    if (planner.route && planner.route !== lastRouteRef.current) {
      lastRouteRef.current = planner.route;
      setSheetExpanded(false);
      setActionMessage("Trasa na mapie — panel możesz otworzyć z dołu.");
    }
    if (!planner.route) lastRouteRef.current = null;
  }, [listOnly, planner.route]);

  useEffect(() => {
    if (listOnly) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (picking) {
        setPicking(null);
        return;
      }
      if (reportPick) {
        setReportPick(false);
        return;
      }
      if (sheetExpanded) setSheetExpanded(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [listOnly, picking, setPicking, reportPick, sheetExpanded]);

  function selectArea(lat: number, lng: number) {
    setError(null);
    setLoading(true);
    currentArea.current = { lat, lng };
    setCenter(currentArea.current);
  }

  function centerOn(point: Point, message: string) {
    setCoords(point);
    selectArea(point.lat, point.lng);
    setMapFocusKey((n) => n + 1);
    setGpsMessage(message);
  }

  function locate() {
    setGpsMessage("Ustalam lokalizację…");
    setActionMessage("");
    setSheetExpanded(false);
    // Already have a fix — snap camera immediately, then refresh GPS
    if (coords) {
      setMapFocusKey((n) => n + 1);
    }
    if (!navigator.geolocation) {
      setGpsMessage(
        "Geolokalizacja niedostępna. Użyj centrum miasta albo współrzędnych.",
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords: position }) => {
        centerOn(
          { lat: position.latitude, lng: position.longitude },
          "Wycentrowano na Twojej lokalizacji.",
        );
      },
      () => {
        if (coords) {
          setMapFocusKey((n) => n + 1);
          setGpsMessage("Wycentrowano na ostatniej znanej pozycji.");
        } else {
          setGpsMessage(
            "Nie udało się ustalić lokalizacji. Sprawdź uprawnienia GPS.",
          );
        }
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  function openBarrier(id: string) {
    setSelectedId(id);
    setSheet("detail");
    setSheetExpanded(true);
    setReportPick(false);
  }

  function openTab(tab: SheetTab) {
    setSheet(tab);
    setSheetExpanded(true);
    setSelectedId(null);
    if (tab !== "report") setReportPick(false);
    if (tab !== "route") planner.setPicking(null);
  }

  function beginRoutePick(endpoint: "start" | "end") {
    setReportPick(false);
    setSelectedId(null);
    setSearchPlace(null);
    setSheet("route");
    setSheetExpanded(false);
    planner.setPicking(endpoint);
    setGpsMessage("");
    setActionMessage("");
  }

  function beginReportPick() {
    planner.setPicking(null);
    setSelectedId(null);
    setSearchPlace(null);
    setSheet("report");
    setSheetExpanded(false);
    setReportPick(true);
    setGpsMessage("");
    setActionMessage("");
  }

  function cancelPick() {
    planner.setPicking(null);
    setReportPick(false);
  }

  function confirmMapCenter() {
    const point = mapViewRef.current;
    applyPickedPoint(point);
  }

  function applyPickedPoint(point: Point) {
    if (planner.picking) {
      const which = planner.picking;
      planner.applyPick(point);
      setSheet("route");
      setSheetExpanded(true);
      setActionMessage(
        which === "start"
          ? "Start ustawiony — możesz wskazać cel."
          : "Cel ustawiony.",
      );
      return;
    }
    if (reportPick) {
      setReportPoint(point);
      setReportInput(`${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`);
      setReportPick(false);
      setSheet("report");
      setSheetExpanded(true);
      setActionMessage("Lokalizacja zgłoszenia ustawiona.");
    }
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
    const point =
      reportPoint ?? (reportInput ? parsePoint(reportInput) : null) ?? coords;
    if (!point) {
      setReportFailed(true);
      setReportMessage("Wskaż miejsce na mapie albo podaj współrzędne.");
      return;
    }
    if (!categoryCode || description.trim().length < 3) {
      setReportFailed(true);
      setReportMessage("Wybierz kategorię i wpisz opis (min. 3 znaki).");
      return;
    }

    setReportBusy(true);
    try {
      const created = await createBarrier({
        categoryCode,
        description: description.trim(),
        lat: point.lat,
        lng: point.lng,
        source: "MANUAL",
      });
      const createdPoint = {
        lat: Number(created.lat),
        lng: Number(created.lng),
      };
      setDescription("");
      setReportFailed(false);
      setReportMessage("Zgłoszenie zapisane.");
      setReportPick(false);
      setReportPoint(createdPoint);
      // Nearby query is around map center — after pan-to-pick that can be far
      // from the barrier. Recenter + refresh on the new point so the pin shows.
      selectArea(createdPoint.lat, createdPoint.lng);
      setMapFocusKey((n) => n + 1);
      await refreshBarriers(createdPoint.lat, createdPoint.lng);
      openBarrier(created.id);
      setActionMessage("Zgłoszenie na mapie.");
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
      return false;
    }
    setActionBusyId(`${barrierId}:${action}`);
    setError(null);
    try {
      await createVerification(barrierId, { action });
      setActionMessage("Zapisano weryfikację.");
      void refreshBarriers(center.lat, center.lng).catch(() => undefined);
      return true;
    } catch (err) {
      const status =
        err && typeof err === "object" && "status" in err
          ? Number((err as { status?: number }).status)
          : 0;
      setError(
        status === 409 && action !== "RESOLVED"
          ? "Tę akcję już zapisałeś dla tej bariery."
          : err instanceof Error
            ? err.message
            : "Nie udało się zapisać weryfikacji",
      );
      return false;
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
      setActionMessage("Potwierdzono ze zdjęciem.");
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

  function handleMapPick(point: Point) {
    if (planner.picking || reportPick) {
      applyPickedPoint(point);
      return;
    }
    // Tap map → hide panel (Yanosik / Maps)
    setSheetExpanded(false);
    if (sheet === "detail") {
      setSelectedId(null);
      setSheet("list");
    }
  }

  const isPicking = Boolean(planner.picking) || reportPick;
  const pickTitle = planner.picking
    ? planner.picking === "start"
      ? "Ustaw start trasy"
      : "Ustaw cel trasy"
    : "Ustaw miejsce zgłoszenia";
  const pickHint =
    "Przesuń mapę tak, by krzyżyk trafił w punkt — albo stuknij mapę.";

  const statusBanner = isPicking ? null : gpsMessage || actionMessage || error;

  if (listOnly) {
    return (
      <ListLayout
        sessionEmail={session?.user?.email}
        canAdmin={canAdmin}
        onSignOut={async () => {
          await authClient.signOut();
          router.replace("/logowanie");
        }}
        areaInput={areaInput}
        setAreaInput={setAreaInput}
        selectArea={selectArea}
        locate={locate}
        center={center}
        actionMessage={actionMessage || gpsMessage}
        loading={loading}
        error={error}
        barriers={listedBarriers}
        selectedId={selectedId}
        onSelect={openBarrier}
        session={Boolean(session?.user)}
        canModerate={canModerate}
        pendingOnly={pendingOnly}
        onPendingOnlyChange={setPendingOnly}
        onVerify={onVerify}
        actionBusyId={actionBusyId}
        onPhotoConfirm={onPhotoConfirm}
        photoBusyId={photoBusyId}
        voiceTextById={voiceTextById}
        setVoiceTextById={setVoiceTextById}
        onVoiceNote={onVoiceNote}
        voiceBusyId={voiceBusyId}
      />
    );
  }

  // View follows `center` (search / pick / area). GPS is only the blue dot.
  const mapLat = center.lat;
  const mapLng = center.lng;

  const peekLabel = planner.route
    ? `Trasa · ${
        planner.route.distance < 1000
          ? `${Math.round(planner.route.distance)} m`
          : `${(planner.route.distance / 1000).toFixed(1)} km`
      }${nearRoute.size ? ` · ${nearRoute.size} na drodze` : ""}`
    : loading
      ? "Ładuję bariery…"
      : `${barriers.length} barier w okolicy`;

  return (
    <div className="bb-map-shell relative h-dvh w-full overflow-hidden bg-muted">
      <SkipLink href="#map-sheet" className="focus:left-3 focus:top-3">
        Przejdź do panelu mapy
      </SkipLink>
      <SkipLink href="#map-search" className="focus:left-3 focus:top-14">
        Przejdź do wyszukiwania
      </SkipLink>

      <div
        className="absolute inset-0 z-0"
        role="region"
        aria-label="Mapa barier i trasy pieszej"
      >
        <BarriersMapDynamic
          lat={mapLat}
          lng={mapLng}
          userPosition={coords}
          barriers={barriers}
          onSelect={openBarrier}
          start={planner.start}
          end={planner.end}
          route={planner.route}
          highlightIds={nearRoute}
          selectedId={selectedId}
          focusKey={mapFocusKey}
          className="h-full w-full rounded-none border-0"
          pickActive={isPicking}
          onViewChange={(point) => {
            mapViewRef.current = point;
          }}
          onPick={handleMapPick}
        />
      </div>

      {isPicking ? (
        <div
          className="pointer-events-none absolute inset-0 z-[15] flex items-center justify-center"
          aria-hidden
        >
          <span className="bb-map-crosshair" />
        </div>
      ) : null}

      {/* Dim map when sheet open — tap to dismiss */}
      {sheetExpanded ? (
        <button
          type="button"
          className="absolute inset-0 z-10 bg-black/25 focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Zamknij panel i wróć do mapy"
          onClick={() => setSheetExpanded(false)}
        />
      ) : null}

      {/* Top: search + profile (Maps / Yanosik) */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Link
          href="/"
          className="pointer-events-auto mt-1 hidden min-h-11 items-center rounded-full border border-border/80 bg-background px-3 py-2 font-heading text-sm font-semibold text-foreground shadow-md focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
        >
          BezBarier — strona główna
        </Link>
        <div id="map-search" className="pointer-events-auto min-w-0 flex-1">
          <MapSearchBar
            onFocus={() => setSheetExpanded(false)}
            onSelect={(place) => {
              selectArea(place.lat, place.lng);
              setMapFocusKey((n) => n + 1);
              setSheetExpanded(false);
              setSearchPlace({
                lat: place.lat,
                lng: place.lng,
                label: place.label,
              });
              setGpsMessage("");
            }}
          />
        </div>
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 pt-0.5">
          <Link
            href="/bariery"
            className="inline-flex size-11 items-center justify-center rounded-full border border-border/80 bg-background text-foreground shadow-md focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Otwórz listę barier bez mapy"
          >
            <List className="size-5" aria-hidden />
          </Link>
          {canAdmin && (
            <Link
              href="/admin"
              className="rounded-md bg-background px-3 py-2 text-sm font-medium underline underline-offset-4"
            >
              Panel admina
            </Link>
          )}
          <Link
            href="/profil"
            className="inline-flex size-11 items-center justify-center rounded-full border border-border/80 bg-background text-foreground shadow-md focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Profil użytkownika"
          >
            <UserRound className="size-5" aria-hidden />
          </Link>
        </div>
      </header>

      {/* FABs — above collapsed peek; during pick only GPS (center under crosshair) */}
      <div
        className={`absolute right-3 z-20 flex flex-col gap-2 transition-[bottom] ${
          isPicking
            ? "bottom-36"
            : sheetExpanded
              ? "bottom-[min(52vh,28rem)]"
              : "bottom-24"
        }`}
        role="toolbar"
        aria-label="Szybkie akcje mapy"
      >
        <Button
          type="button"
          size="icon-lg"
          variant="secondary"
          className="rounded-full border border-border shadow-lg"
          onClick={locate}
          aria-label="Wycentruj mapę na mojej lokalizacji"
        >
          <LocateFixed className="size-5" aria-hidden />
        </Button>
        {!isPicking ? (
          <Button
            type="button"
            size="icon-lg"
            className="rounded-full shadow-lg"
            onClick={beginReportPick}
            aria-label="Zgłoś barierę — wskaż miejsce na mapie"
          >
            <Plus className="size-6" aria-hidden />
          </Button>
        ) : null}
      </div>

      {searchPlace && !isPicking ? (
        <div
          role="region"
          aria-label="Wybrane miejsce z wyszukiwania"
          className="absolute inset-x-3 top-[4.75rem] z-30 rounded-2xl border border-border bg-background p-3 shadow-lg sm:top-20"
        >
          <p className="truncate text-sm font-semibold text-foreground">
            {searchPlace.label}
          </p>
          <p className="mt-0.5 text-xs text-foreground/75">
            Co chcesz zrobić z tym miejscem?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="min-h-11 flex-1"
              onClick={() => {
                planner.change("end", searchPlace.label, searchPlace);
                setSearchPlace(null);
                setSheet("route");
                setSheetExpanded(true);
                setActionMessage("Ustawiono jako cel trasy.");
              }}
            >
              Cel trasy
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="min-h-11 flex-1"
              onClick={() => {
                planner.change("start", searchPlace.label, searchPlace);
                setSearchPlace(null);
                setSheet("route");
                setSheetExpanded(true);
                setActionMessage("Ustawiono jako start trasy.");
              }}
            >
              Start
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 flex-1"
              onClick={() => {
                setReportPoint(searchPlace);
                setReportInput(searchPlace.label);
                setReportPick(false);
                setSearchPlace(null);
                openTab("report");
                setActionMessage("Lokalizacja zgłoszenia z wyszukiwania.");
              }}
            >
              Zgłoś tu
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="min-h-11"
              aria-label="Zamknij wybrane miejsce"
              onClick={() => setSearchPlace(null)}
            >
              <X className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      ) : null}

      {proximity.alert && !sheetExpanded && !isPicking && !searchPlace && (
        <div className="pointer-events-none absolute inset-x-3 top-32 z-[32] mx-auto max-w-[25rem] sm:inset-x-5 sm:mx-0">
          <BarrierNavigationAlert
            key={proximity.alert.barrier.id}
            alert={proximity.alert}
            busy={actionBusyId !== null}
            onDismiss={proximity.dismiss}
            onVote={async (action) => {
              const current = proximity.alert;
              if (current && (await onVerify(current.barrier.id, action)))
                proximity.dismiss();
            }}
            onDetails={() => {
              const current = proximity.alert;
              if (!current) return;
              setProximityDetail(current.barrier);
              planner.setPicking(null);
              openBarrier(current.barrier.id);
              proximity.dismiss();
            }}
          />
        </div>
      )}

      {statusBanner && !searchPlace ? (
        <p
          role={error && statusBanner === error ? "alert" : "status"}
          aria-live={error && statusBanner === error ? "assertive" : "polite"}
          className="pointer-events-none absolute inset-x-3 top-[4.75rem] z-20 rounded-full border border-border bg-background px-3 py-2 text-center text-xs font-medium text-foreground shadow-md sm:top-20 sm:text-sm"
        >
          {statusBanner}
        </p>
      ) : null}

      {planner.route && nearRoute.size > 0 && !sheetExpanded && !isPicking ? (
        <p
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-x-3 top-[7.25rem] z-20 rounded-full bg-orange-800 px-3 py-2 text-center text-xs font-medium text-white shadow-md sm:text-sm"
        >
          Na trasie: {nearRoute.size}{" "}
          {nearRoute.size === 1 ? "bariera" : "barier"} — otwórz panel Bariery
        </p>
      ) : null}

      {isPicking ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="map-pick-title"
          aria-describedby="map-pick-hint"
          className="absolute inset-x-0 bottom-0 z-40 border-t border-border bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(0,0,0,0.18)]"
        >
          <p
            id="map-pick-title"
            className="font-heading text-base font-semibold text-foreground"
          >
            {pickTitle}
          </p>
          <p id="map-pick-hint" className="mt-1 text-sm text-foreground/85">
            {pickHint}
          </p>
          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-12 flex-1"
              onClick={cancelPick}
            >
              Anuluj
            </Button>
            <Button
              type="button"
              className="min-h-12 flex-1"
              onClick={confirmMapCenter}
            >
              Tu jest punkt
            </Button>
          </div>
        </div>
      ) : null}

      {/* Bottom sheet */}
      <section
        id="map-sheet"
        tabIndex={-1}
        aria-label="Panel mapy"
        aria-hidden={isPicking || undefined}
        className={`absolute inset-x-0 bottom-0 z-30 flex flex-col rounded-t-2xl border border-border border-b-0 bg-background shadow-[0_-8px_30px_rgba(0,0,0,0.18)] transition-[max-height,transform,opacity] duration-200 ${
          isPicking
            ? "pointer-events-none max-h-0 translate-y-full opacity-0"
            : sheetExpanded
              ? "max-h-[78dvh]"
              : "max-h-[5.5rem]"
        }`}
      >
        <button
          type="button"
          className="flex min-h-11 w-full touch-none flex-col items-center px-4 pt-2 pb-1 focus-visible:bg-muted focus-visible:outline-none"
          onClick={() => {
            if (sheetDragMoved.current) return;
            setSheetExpanded((v) => !v);
          }}
          onPointerDown={onSheetPointerDown}
          onPointerMove={onSheetPointerMove}
          onPointerUp={onSheetPointerUp}
          onPointerCancel={() => {
            sheetDrag.current = null;
          }}
          aria-expanded={sheetExpanded}
          aria-controls="map-sheet-panel"
        >
          <span
            className="mb-2 h-1.5 w-10 rounded-full bg-foreground/35"
            aria-hidden
          />
          {!sheetExpanded ? (
            <span className="flex w-full items-center justify-between gap-2 pb-2 text-left text-sm text-foreground">
              <span className="min-w-0 truncate font-medium">{peekLabel}</span>
              <ChevronUp className="size-5 shrink-0" aria-hidden />
            </span>
          ) : (
            <span className="sr-only">
              Zwiń panel — Escape, przeciągnij w dół albo kliknij mapę
            </span>
          )}
        </button>

        {sheetExpanded ? (
          <>
            <div
              className="flex gap-1 border-b border-border px-2 pb-2"
              role="tablist"
              aria-label="Sekcje panelu mapy"
              onKeyDown={(e) => {
                const order = ["route", "list", "report"] as const;
                const current =
                  sheet === "detail"
                    ? "list"
                    : sheet === "route" || sheet === "list" || sheet === "report"
                      ? sheet
                      : "list";
                const i = order.indexOf(current);
                if (i < 0) return;
                if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                  e.preventDefault();
                  openTab(order[(i + 1) % order.length]);
                } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                  e.preventDefault();
                  openTab(order[(i - 1 + order.length) % order.length]);
                } else if (e.key === "Home") {
                  e.preventDefault();
                  openTab("route");
                } else if (e.key === "End") {
                  e.preventDefault();
                  openTab("report");
                }
              }}
            >
              {(
                [
                  ["route", "Trasa", Navigation, "map-panel-route"],
                  ["list", "Bariery", MapPinned, "map-panel-list"],
                  ["report", "Zgłoś", Plus, "map-panel-report"],
                ] as const
              ).map(([id, label, Icon, panelId]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`map-tab-${id}`}
                  aria-controls={panelId}
                  aria-selected={
                    sheet === id || (sheet === "detail" && id === "list")
                  }
                  tabIndex={
                    sheet === id || (sheet === "detail" && id === "list")
                      ? 0
                      : -1
                  }
                  className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring ${
                    sheet === id || (sheet === "detail" && id === "list")
                      ? "bg-primary text-primary-foreground"
                      : "text-foreground hover:bg-muted"
                  }`}
                  onClick={() => openTab(id)}
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                </button>
              ))}
            </div>

            <div
              id="map-sheet-panel"
              role="tabpanel"
              aria-labelledby={
                sheet === "detail"
                  ? "map-tab-list"
                  : `map-tab-${sheet === "route" || sheet === "list" || sheet === "report" ? sheet : "list"}`
              }
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
            >
              {sheet === "route" ? (
                <div id="map-panel-route">
                  <RoutePlannerForm
                    planner={planner}
                    hasPosition={coords !== null}
                    onPickOnMap={beginRoutePick}
                  />
                </div>
              ) : null}

              {sheet === "list" ? (
                <div id="map-panel-list">
                  <BarrierListPanel
                    loading={loading}
                    error={error}
                    barriers={listedBarriers}
                    nearRoute={nearRoute}
                    selectedId={selectedId}
                    onSelect={openBarrier}
                    onLocate={locate}
                    areaHint={`${center.lat.toFixed(4)}, ${center.lng.toFixed(4)}`}
                    canModerate={canModerate}
                    pendingOnly={pendingOnly}
                    onPendingOnlyChange={setPendingOnly}
                  />
                </div>
              ) : null}

              {sheet === "report" ? (
                <div id="map-panel-report">
                  <ReportPanel
                    session={Boolean(session?.user)}
                    categories={categories}
                    categoryCode={categoryCode}
                    setCategoryCode={setCategoryCode}
                    description={description}
                    setDescription={setDescription}
                    reportInput={reportInput}
                    setReportInput={setReportInput}
                    setReportPoint={setReportPoint}
                    reportPick={reportPick}
                    onBeginPick={beginReportPick}
                    onCancelPick={cancelPick}
                    reportBusy={reportBusy}
                    reportMessage={reportMessage}
                    reportFailed={reportFailed}
                    onReport={onReport}
                    plannerPicking={Boolean(planner.picking)}
                  />
                </div>
              ) : null}

              {sheet === "detail" && selected ? (
                <div id="map-panel-list">
                  <BarrierDetailPanel
                    barrier={selected}
                    onRoute={nearRoute.has(selected.id)}
                    onClose={() => {
                      setSelectedId(null);
                      setSheetExpanded(false);
                      setSheet("list");
                    }}
                    session={Boolean(session?.user)}
                    canModerate={canModerate}
                    onVerify={onVerify}
                    actionBusyId={actionBusyId}
                    onPhotoConfirm={onPhotoConfirm}
                    photoBusyId={photoBusyId}
                    voiceText={voiceTextById[selected.id] ?? ""}
                    setVoiceText={(value) =>
                      setVoiceTextById((prev) => ({
                        ...prev,
                        [selected.id]: value,
                      }))
                    }
                    onVoiceNote={() => onVoiceNote(selected)}
                    voiceBusy={voiceBusyId === selected.id}
                  />
                </div>
              ) : null}

              {sheet === "detail" && !selected ? (
                <p className="text-sm text-foreground" role="status">
                  Wybierz barierę na mapie lub z listy.
                </p>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="min-h-11 flex-1"
              onClick={() => openTab("route")}
            >
              <Navigation className="size-4" aria-hidden />
              Trasa
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="min-h-11 flex-1"
              onClick={() => openTab("list")}
            >
              <MapPinned className="size-4" aria-hidden />
              Bariery
            </Button>
            {planner.route ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11 shrink-0"
                onClick={() => {
                  planner.clearRoute();
                  setActionMessage("Wyczyszczono trasę.");
                }}
              >
                Wyczyść
              </Button>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

function BarrierListPanel({
  loading,
  error,
  barriers,
  nearRoute,
  selectedId,
  onSelect,
  onLocate,
  areaHint,
  canModerate,
  pendingOnly,
  onPendingOnlyChange,
}: {
  loading: boolean;
  error: string | null;
  barriers: BarrierNearby[];
  nearRoute: Set<string>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onLocate: () => void;
  areaHint: string;
  canModerate: boolean;
  pendingOnly: boolean;
  onPendingOnlyChange: (v: boolean) => void;
}) {
  const sorted = useMemo(() => {
    return [...barriers].sort((a, b) => {
      const ar = nearRoute.has(a.id) ? 0 : 1;
      const br = nearRoute.has(b.id) ? 0 : 1;
      if (ar !== br) return ar - br;
      const ap = a.status_code === "REPORTED" ? 0 : 1;
      const bp = b.status_code === "REPORTED" ? 0 : 1;
      return ap - bp;
    });
  }, [barriers, nearRoute]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-semibold">W okolicy</h2>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11"
          onClick={onLocate}
          aria-label="Wycentruj mapę na mojej lokalizacji GPS"
        >
          GPS
        </Button>
      </div>
      <p className="text-xs text-foreground/75">Środek: {areaHint} · 1 km</p>
      {canModerate ? (
        <Button
          type="button"
          size="sm"
          variant={pendingOnly ? "default" : "outline"}
          className="min-h-11 w-full"
          aria-pressed={pendingOnly}
          onClick={() => onPendingOnlyChange(!pendingOnly)}
        >
          {pendingOnly ? "Pokaż wszystkie" : "Tylko do weryfikacji"}
        </Button>
      ) : null}
      <StatusLine
        loading={loading}
        error={error}
        empty={
          !loading && !error && barriers.length === 0
            ? "Brak zgłoszonych barier w promieniu 1 km."
            : null
        }
      />
      <ul className="divide-y divide-border" aria-label="Bariery na mapie">
        {sorted.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => onSelect(b.id)}
              aria-current={selectedId === b.id ? "true" : undefined}
              className={`flex min-h-14 w-full flex-col items-start gap-0.5 rounded-md px-1 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                selectedId === b.id ? "bg-secondary/50" : ""
              }`}
            >
              <span className="font-medium text-foreground">
                {b.category_name}
                {nearRoute.has(b.id) ? (
                  <span className="ml-2 text-xs font-semibold text-orange-800">
                    na trasie
                  </span>
                ) : null}
                {b.status_code === "REPORTED" ? (
                  <span className="ml-2 text-xs font-semibold text-amber-800">
                    do weryfikacji
                  </span>
                ) : null}
              </span>
              <span className="line-clamp-2 text-sm text-foreground/85">
                {b.description}
              </span>
              <span className="text-xs text-foreground/80">
                {b.status_name}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ReportPanel({
  session,
  categories,
  categoryCode,
  setCategoryCode,
  description,
  setDescription,
  reportInput,
  setReportInput,
  setReportPoint,
  reportPick,
  onBeginPick,
  onCancelPick,
  reportBusy,
  reportMessage,
  reportFailed,
  onReport,
  plannerPicking,
}: {
  session: boolean;
  categories: BarrierCategory[];
  categoryCode: string;
  setCategoryCode: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  reportInput: string;
  setReportInput: (v: string) => void;
  setReportPoint: (p: Point | null) => void;
  reportPick: boolean;
  onBeginPick: () => void;
  onCancelPick: () => void;
  reportBusy: boolean;
  reportMessage: string | null;
  reportFailed: boolean;
  onReport: (e: React.FormEvent) => void;
  plannerPicking: boolean;
}) {
  if (!session) {
    return (
      <p className="text-sm text-foreground">
        <Link
          href="/logowanie"
          className="font-medium underline underline-offset-4"
        >
          Zaloguj się
        </Link>
        , aby wysłać zgłoszenie.
      </p>
    );
  }

  const hasPoint = Boolean(parsePoint(reportInput));

  return (
    <form onSubmit={onReport} aria-busy={reportBusy} className="space-y-3">
      <h2 className="font-heading text-lg font-semibold">Zgłoś barierę</h2>
      <div className="rounded-xl border border-border bg-muted/30 p-3">
        <p className="text-sm font-semibold text-foreground">Lokalizacja</p>
        <p className="mt-1 text-sm text-foreground/85">
          {hasPoint
            ? reportInput
            : "Ustaw punkt na mapie (krzyżyk + „Tu jest punkt”)."}
        </p>
        <Button
          type="button"
          className="mt-3 min-h-11 w-full"
          variant={reportPick ? "default" : "secondary"}
          disabled={plannerPicking}
          aria-pressed={reportPick}
          onClick={() => (reportPick ? onCancelPick() : onBeginPick())}
        >
          <MapPinned className="size-4" aria-hidden />
          {reportPick ? "Anuluj wskazywanie" : "Wskaż na mapie"}
        </Button>
      </div>
      <details className="rounded-lg border border-border/80 px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium text-foreground">
          Wpisz adres lub współrzędne
        </summary>
        <div className="mt-3">
          <PlaceField
            label="Lokalizacja"
            value={reportInput}
            onChange={(value) => {
              setReportInput(value);
              setReportPoint(parsePoint(value));
            }}
            onSelect={(place) => {
              setReportInput(place.label);
              setReportPoint(place);
              onCancelPick();
            }}
          />
        </div>
      </details>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Kategoria
        <select
          className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base"
          value={categoryCode}
          onChange={(e) => setCategoryCode(e.target.value)}
          required
        >
          {categories.length === 0 ? (
            <option value="">Brak kategorii</option>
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
          placeholder="Np. schody bez podjazdu przy wejściu"
        />
      </label>
      {reportMessage ? (
        <p
          className={
            reportFailed
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
          role={reportFailed ? "alert" : "status"}
        >
          {reportMessage}
        </p>
      ) : null}
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={reportBusy || categories.length === 0}
      >
        {reportBusy ? "Wysyłanie…" : "Wyślij zgłoszenie"}
      </Button>
    </form>
  );
}

function BarrierDetailPanel({
  barrier,
  onRoute,
  onClose,
  session,
  canModerate,
  onVerify,
  actionBusyId,
  onPhotoConfirm,
  photoBusyId,
  voiceText,
  setVoiceText,
  onVoiceNote,
  voiceBusy,
}: {
  barrier: BarrierNearby;
  onRoute: boolean;
  onClose: () => void;
  session: boolean;
  canModerate: boolean;
  onVerify: (id: string, action: VerificationAction) => void;
  actionBusyId: string | null;
  onPhotoConfirm: (id: string, file: File | null | undefined) => void;
  photoBusyId: string | null;
  voiceText: string;
  setVoiceText: (v: string) => void;
  onVoiceNote: () => void;
  voiceBusy: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-semibold">
            {barrier.category_name}
          </h2>
          <p className="text-sm text-foreground/85">
            {barrier.status_name}
            {barrier.status_code === "REPORTED" ? (
              <span className="font-semibold text-amber-800">
                {" "}
                · do weryfikacji
              </span>
            ) : null}
            {onRoute ? (
              <span className="font-semibold text-orange-800">
                {" "}
                · na trasie
              </span>
            ) : null}
          </p>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-11"
          onClick={onClose}
          aria-label="Zamknij szczegóły"
        >
          <X className="size-5" aria-hidden />
        </Button>
      </div>
      <p className="text-sm text-foreground">{barrier.description}</p>
      <p className="text-xs text-foreground/75">
        {Number(barrier.lat).toFixed(5)}, {Number(barrier.lng).toFixed(5)}
      </p>

      {session && (
        <BarrierActions
          barrier={barrier}
          canModerate={canModerate}
          onVerify={onVerify}
          actionBusyId={actionBusyId}
          onPhotoConfirm={onPhotoConfirm}
          photoBusyId={photoBusyId}
          voiceText={voiceText}
          setVoiceText={setVoiceText}
          onVoiceNote={onVoiceNote}
          voiceBusy={voiceBusy}
        />
      )}
    </div>
  );
}

function ListLayout({
  sessionEmail,
  canAdmin,
  onSignOut,
  areaInput,
  setAreaInput,
  selectArea,
  locate,
  center,
  actionMessage,
  loading,
  error,
  barriers,
  selectedId,
  onSelect,
  session,
  canModerate,
  pendingOnly,
  onPendingOnlyChange,
  onVerify,
  actionBusyId,
  onPhotoConfirm,
  photoBusyId,
  voiceTextById,
  setVoiceTextById,
  onVoiceNote,
  voiceBusyId,
}: {
  sessionEmail?: string | null;
  canAdmin: boolean;
  onSignOut: () => Promise<void>;
  areaInput: string;
  setAreaInput: (v: string) => void;
  selectArea: (lat: number, lng: number) => void;
  locate: () => void;
  center: Point;
  actionMessage: string;
  loading: boolean;
  error: string | null;
  barriers: BarrierNearby[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  session: boolean;
  canModerate: boolean;
  pendingOnly: boolean;
  onPendingOnlyChange: (v: boolean) => void;
  onVerify: (id: string, action: VerificationAction) => void;
  actionBusyId: string | null;
  onPhotoConfirm: (id: string, file: File | null | undefined) => void;
  photoBusyId: string | null;
  voiceTextById: Record<string, string>;
  setVoiceTextById: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  onVoiceNote: (b: BarrierNearby) => void;
  voiceBusyId: string | null;
}) {
  return (
    <main className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-6 py-10">
      <a
        href="#bariery-lista"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-foreground focus:underline"
      >
        Przejdź do listy barier
      </a>
      <div className="flex items-center justify-between gap-4">
        <Link href="/" className="font-heading text-lg font-semibold">
          BezBarier
        </Link>
        <nav className="flex items-center gap-2" aria-label="Nawigacja listy">
          <Link
            href="/mapa"
            className="min-h-11 inline-flex items-center text-sm underline underline-offset-4"
          >
            Mapa
          </Link>
          {sessionEmail ? (
            <>
              {canAdmin && (
                <Link
                  href="/admin"
                  className="rounded-md bg-background px-3 py-2 text-sm font-medium underline underline-offset-4"
                >
                  Panel admina
                </Link>
              )}
              <Link
                href="/profil"
                className="min-h-11 inline-flex items-center text-sm underline underline-offset-4"
              >
                Profil
              </Link>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11"
                onClick={onSignOut}
              >
                Wyloguj
              </Button>
            </>
          ) : null}
        </nav>
      </div>
      <h1 className="mt-10 font-heading text-3xl font-semibold tracking-tight">
        Lista barier
      </h1>
      <section className="mt-6 space-y-3" aria-label="Filtr obszaru">
        <PlaceField
          label="Obszar"
          value={areaInput}
          onChange={setAreaInput}
          onSelect={(place) => {
            setAreaInput(place.label);
            selectArea(place.lat, place.lng);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={locate}
          >
            Moja lokalizacja
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => selectArea(BYDGOSZCZ.lat, BYDGOSZCZ.lng)}
          >
            Centrum Bydgoszczy
          </Button>
          {canModerate ? (
            <Button
              type="button"
              variant={pendingOnly ? "default" : "outline"}
              className="min-h-11"
              aria-pressed={pendingOnly}
              onClick={() => onPendingOnlyChange(!pendingOnly)}
            >
              {pendingOnly ? "Pokaż wszystkie" : "Do weryfikacji"}
            </Button>
          ) : null}
        </div>
        <p className="text-sm text-foreground/75">
          Środek: {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
        </p>
        {actionMessage ? (
          <p role="status" className="text-sm text-foreground">
            {actionMessage}
          </p>
        ) : null}
      </section>
      <section id="bariery-lista" className="mt-8">
        <StatusLine
          loading={loading}
          error={error}
          empty={
            !loading && !error && barriers.length === 0
              ? pendingOnly
                ? "Brak barier do weryfikacji w promieniu 1 km."
                : "Brak zgłoszonych barier w promieniu 1 km."
              : null
          }
        />
        <ul className="mt-4 flex flex-col gap-4" aria-label="Bariery w okolicy">
          {barriers.map((b) => (
            <li
              key={b.id}
              className={`border-t border-border pt-3 ${
                selectedId === b.id ? "bg-secondary/40 px-2" : ""
              }`}
            >
              <button
                type="button"
                className="min-h-14 w-full rounded-md py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onSelect(b.id)}
              >
                <span className="font-heading text-lg font-semibold text-foreground">
                  {b.category_name} · {b.status_name}
                  {b.status_code === "REPORTED" ? (
                    <span className="ml-2 text-sm font-semibold text-amber-800">
                      do weryfikacji
                    </span>
                  ) : null}
                </span>
                <p className="mt-1 text-sm text-foreground/85">
                  {b.description}
                </p>
              </button>
              {session && selectedId === b.id ? (
                <BarrierActions
                  barrier={b}
                  canModerate={canModerate}
                  onVerify={onVerify}
                  actionBusyId={actionBusyId}
                  onPhotoConfirm={onPhotoConfirm}
                  photoBusyId={photoBusyId}
                  voiceText={voiceTextById[b.id] ?? ""}
                  setVoiceText={(value) =>
                    setVoiceTextById((prev) => ({ ...prev, [b.id]: value }))
                  }
                  onVoiceNote={() => onVoiceNote(b)}
                  voiceBusy={voiceBusyId === b.id}
                />
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function BarrierActions({
  barrier,
  canModerate,
  onVerify,
  actionBusyId,
  onPhotoConfirm,
  photoBusyId,
  voiceText,
  setVoiceText,
  onVoiceNote,
  voiceBusy,
}: {
  barrier: BarrierNearby;
  canModerate: boolean;
  onVerify: (id: string, action: VerificationAction) => void;
  actionBusyId: string | null;
  onPhotoConfirm: (id: string, file: File | null | undefined) => void;
  photoBusyId: string | null;
  voiceText: string;
  setVoiceText: (v: string) => void;
  onVoiceNote: () => void;
  voiceBusy: boolean;
}) {
  const votes = barrier.removal_votes ?? 0;
  const threshold = barrier.resolution_vote_threshold ?? 3;
  return (
    <div className="mt-3 flex flex-col gap-3" aria-label="Moderacja bariery">
      <p className="text-sm text-muted-foreground" role="status">
        Głosy „Nie ma już”: {votes} / {threshold}
      </p>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["CONFIRM", "Potwierdź, że jest"],
            ["DENY", "Nie ma już"],
          ] as const
        ).map(([action, label]) => (
          <Button
            key={action}
            type="button"
            size="sm"
            className="min-h-11"
            variant={action === "DENY" ? "outline" : "default"}
            disabled={
              actionBusyId !== null || barrier.status_code === "RESOLVED"
            }
            onClick={() => onVerify(barrier.id, action)}
          >
            {actionBusyId === `${barrier.id}:${action}` ? "Zapisuję…" : label}
          </Button>
        ))}
        {canModerate && barrier.status_code !== "RESOLVED" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11"
            disabled={actionBusyId !== null || votes < threshold}
            onClick={() => onVerify(barrier.id, "RESOLVED")}
          >
            Oznacz jako rozwiązaną
          </Button>
        )}
      </div>
      {canModerate && barrier.status_code !== "RESOLVED" && (
        <>
          <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
            Potwierdź ze zdjęciem
            <input
              type="file"
              accept="image/*"
              disabled={photoBusyId === barrier.id}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void onPhotoConfirm(barrier.id, file);
              }}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
            Notatka
            <input
              className="bb-field"
              value={voiceText}
              onChange={(e) => setVoiceText(e.target.value)}
            />
          </label>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="min-h-11"
            disabled={voiceBusy}
            onClick={onVoiceNote}
          >
            {voiceBusy ? "Zapisywanie…" : "Dodaj notatkę"}
          </Button>
        </>
      )}
    </div>
  );
}
