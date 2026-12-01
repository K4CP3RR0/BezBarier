"use client";

import Link from "next/link";
import { useState } from "react";
import { Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BarrierNearby } from "@/lib/api";
import { getWalkingRoute, parsePoint, type Point, type WalkingRoute } from "@/lib/walking-route";
import { BarriersMapDynamic } from "./barriers-map-dynamic";
import { PlaceField } from "./place-field";

const labels = { start: "Start", end: "Cel" } as const;
type Endpoint = keyof typeof labels;
const fallback = { lat: 53.1235, lng: 18.0084 };
const kilometers = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 });

function formatPoint({ lat, lng }: Point) {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

export function RoutePlanner({ position, barriers, onSelect }: {
  position: Point | null;
  barriers: BarrierNearby[];
  onSelect: (id: string) => void;
}) {
  const [values, setValues] = useState<Record<Endpoint, { label: string; point: Point | null }>>({
    start: { label: "", point: null }, end: { label: "", point: null },
  });
  const [picking, setPicking] = useState<Endpoint | null>(null);
  const [route, setRoute] = useState<WalkingRoute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const start = values.start.point;
  const end = values.end.point;

  function change(endpoint: Endpoint, label: string, point = parsePoint(label)) {
    setValues((previous) => ({ ...previous, [endpoint]: { label, point } }));
    setRoute(null);
    setError("");
  }

  async function plan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!start || !end) {
      setError("Wybierz oba miejsca z wyników, wskaż je na mapie lub wpisz współrzędne.");
      return;
    }
    if (start.lat === end.lat && start.lng === end.lng) {
      setError("Start i cel muszą znajdować się w różnych miejscach.");
      return;
    }
    setPicking(null);
    setError("");
    setRoute(null);
    setBusy(true);
    try {
      setRoute(await getWalkingRoute(start, end));
    } catch (cause) {
      setError(cause instanceof Error && cause.name === "Error"
        ? cause.message : "Nie udało się wyznaczyć trasy. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="route-heading">
      <Link href="/bariery" className="sr-only focus:not-sr-only">Przejdź do listy barier bez mapy</Link>
      <form onSubmit={plan} className="mb-4 space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 id="route-heading" className="flex items-center gap-2 font-heading text-xl font-semibold">
          <Route className="size-5" aria-hidden /> Zaplanuj trasę pieszą
        </h2>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">Punkty trasy</legend>
          {(Object.keys(labels) as Endpoint[]).map((endpoint) => (
            <div className="flex flex-col gap-2" key={endpoint}>
              <PlaceField label={labels[endpoint]} value={values[endpoint].label}
                onChange={(value) => change(endpoint, value)}
                onSelect={(place) => {
                  change(endpoint, place.label, place);
                  setPicking(null);
                }} />
              <Button type="button" variant="outline" size="sm" aria-pressed={picking === endpoint}
                onClick={() => setPicking(picking === endpoint ? null : endpoint)}>
                {picking === endpoint ? "Anuluj wybór" : `Wskaż ${endpoint === "start" ? "start" : "cel"} na mapie`}
              </Button>
              {endpoint === "start" && position && (
                <Button type="button" variant="ghost" size="sm" onClick={() => {
                  change("start", formatPoint(position));
                  setPicking(null);
                }}>Użyj mojej lokalizacji</Button>
              )}
            </div>
          ))}
        </fieldset>
        {picking && <p className="text-sm text-muted-foreground" role="status">
          Kliknij mapę, aby wskazać {picking === "start" ? "start" : "cel"}.
        </p>}
        <p className="text-xs text-muted-foreground">Trasa piesza może prowadzić przez zgłoszone bariery. Wyszukiwanie korzysta z danych OpenStreetMap.</p>
        <Button type="submit" disabled={busy}>{busy ? "Wyznaczam…" : "Wyznacz trasę"}</Button>
        {error && <div role="alert" className="text-sm"><p className="text-destructive">{error}</p><p>Możesz ponowić próbę lub <Link className="underline" href="/bariery">przejść do listy barier</Link>.</p></div>}
        {route && <p className="text-sm font-semibold" role="status">
          {route.distance < 1000 ? `${Math.round(route.distance)} m` : `${kilometers.format(route.distance / 1000)} km`}
          {" · "}około {Math.max(1, Math.round(route.duration / 60))} min pieszo
        </p>}
      </form>
      <BarriersMapDynamic {...(position ?? fallback)} hasPosition={position !== null}
        barriers={barriers} onSelect={onSelect} start={start} end={end} route={route}
        onPick={picking && !busy ? (point) => {
          change(picking, formatPoint(point));
          setPicking(null);
        } : undefined} />
    </section>
  );
}
