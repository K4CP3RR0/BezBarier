"use client";

import { useState } from "react";
import { Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BarrierNearby } from "@/lib/api";
import { getWalkingRoute, parsePoint, type Point, type WalkingRoute } from "@/lib/walking-route";
import { BarriersMapDynamic } from "./barriers-map-dynamic";

const labels = { start: "Start", end: "Cel" } as const;
type Endpoint = keyof typeof labels;
const fallback = { lat: 52.2297, lng: 21.0122 };
const kilometers = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 });

function formatPoint({ lat, lng }: Point) {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

export function RoutePlanner({ position, barriers, onSelect }: {
  position: Point | null;
  barriers: BarrierNearby[];
  onSelect: (id: string) => void;
}) {
  const [values, setValues] = useState({ start: "", end: "" });
  const [picking, setPicking] = useState<Endpoint | null>(null);
  const [route, setRoute] = useState<WalkingRoute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const start = parsePoint(values.start);
  const end = parsePoint(values.end);

  function change(endpoint: Endpoint, value: string) {
    setValues((previous) => ({ ...previous, [endpoint]: value }));
    setRoute(null);
    setError("");
  }

  async function plan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!start || !end) {
      setError("Wskaż oba punkty na mapie lub wpisz współrzędne w formacie 52.22970, 21.01220.");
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
      <form onSubmit={plan} className="mb-4 space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 id="route-heading" className="flex items-center gap-2 font-heading text-xl font-semibold">
          <Route className="size-5" aria-hidden /> Zaplanuj trasę pieszą
        </h2>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">Punkty trasy</legend>
          {(Object.keys(labels) as Endpoint[]).map((endpoint) => (
            <div className="flex flex-col gap-2" key={endpoint}>
              <label className="flex flex-col gap-1 text-sm font-medium">
                {labels[endpoint]}
                <input className="rounded-md border border-border bg-background px-3 py-2 font-normal"
                  value={values[endpoint]} onChange={(event) => change(endpoint, event.target.value)}
                  placeholder="52.22970, 21.01220" />
              </label>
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
        <p className="text-xs text-muted-foreground">Trasa piesza może prowadzić przez zgłoszone bariery.</p>
        <Button type="submit" disabled={busy}>{busy ? "Wyznaczam…" : "Wyznacz trasę"}</Button>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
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
