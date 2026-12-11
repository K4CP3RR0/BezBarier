"use client";

import Link from "next/link";
import { MapPinned, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  routingProfileHint,
  routingProfileLabel,
} from "@/lib/routing-profile";
import { PlaceField } from "./place-field";
import {
  routeEndpointLabels,
  type RouteEndpoint,
  type useRoutePlanner,
} from "./use-route-planner";

const kilometers = new Intl.NumberFormat("pl-PL", {
  maximumFractionDigits: 1,
});

type Planner = ReturnType<typeof useRoutePlanner>;

export function RoutePlannerForm({
  planner,
  hasPosition,
  onPickOnMap,
}: {
  planner: Planner;
  hasPosition: boolean;
  onPickOnMap: (endpoint: RouteEndpoint) => void;
}) {
  const {
    values,
    change,
    picking,
    setPicking,
    route,
    busy,
    error,
    plan,
    useMyLocationAsStart,
    clearRoute,
    roleCode,
    routingProfile,
    activeProfile,
  } = planner;

  const profileHint = routingProfileHint(roleCode);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void plan();
      }}
      className="space-y-4"
      aria-labelledby="route-heading"
      aria-describedby="route-profile-hint route-hint"
      aria-busy={busy}
    >
      <h2
        id="route-heading"
        className="flex items-center gap-2 font-heading text-lg font-semibold text-foreground"
      >
        <Route className="size-5" aria-hidden />
        {routingProfileLabel(routingProfile)}
      </h2>

      <p id="route-profile-hint" className="text-sm text-foreground/85" role="status">
        {profileHint}
      </p>

      <p className="text-sm text-foreground/85">
        Wskaż start na mapie, wróć do panelu, potem tak samo cel.
      </p>

      <div className="grid gap-2">
        {(Object.keys(routeEndpointLabels) as RouteEndpoint[]).map(
          (endpoint) => {
            const point = values[endpoint].point;
            const label = values[endpoint].label;
            const active = picking === endpoint;
            return (
              <div
                key={endpoint}
                className="rounded-xl border border-border bg-muted/30 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {routeEndpointLabels[endpoint]}
                    </p>
                    <p className="truncate text-sm text-foreground/80">
                      {point
                        ? label.includes(",")
                          ? `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`
                          : label
                        : "Jeszcze nie wybrano"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-11 shrink-0"
                    variant={active ? "default" : "secondary"}
                    aria-pressed={active}
                    onClick={() =>
                      active ? setPicking(null) : onPickOnMap(endpoint)
                    }
                  >
                    <MapPinned className="size-4" aria-hidden />
                    {active ? "Anuluj" : "Na mapie"}
                  </Button>
                </div>
                {endpoint === "start" && hasPosition ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 min-h-11 w-full justify-start"
                    onClick={useMyLocationAsStart}
                  >
                    Użyj mojej lokalizacji GPS
                  </Button>
                ) : null}
              </div>
            );
          },
        )}
      </div>

      <details className="rounded-lg border border-border/80 px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium text-foreground">
          Wpisz adres lub współrzędne
        </summary>
        <fieldset disabled={busy} className="mt-3 grid gap-3">
          <legend className="sr-only">Punkty trasy — tekstowo</legend>
          {(Object.keys(routeEndpointLabels) as RouteEndpoint[]).map(
            (endpoint) => (
              <PlaceField
                key={endpoint}
                label={routeEndpointLabels[endpoint]}
                value={values[endpoint].label}
                onChange={(value) => change(endpoint, value)}
                onSelect={(place) => {
                  change(endpoint, place.label, place);
                  setPicking(null);
                }}
              />
            ),
          )}
        </fieldset>
      </details>

      <p className="text-sm text-foreground/85" id="route-hint">
        Trasa może prowadzić przez zgłoszone bariery. Pomarańczowe pinezki =
        bariery blisko trasy.
      </p>
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={busy}
        aria-describedby="route-hint"
      >
        {busy ? "Wyznaczam…" : "Wyznacz trasę"}
      </Button>
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
          aria-live="assertive"
        >
          <p className="font-medium text-destructive">{error}</p>
          <p className="mt-1 text-foreground">
            Możesz ponowić próbę lub{" "}
            <Link className="underline underline-offset-4" href="/bariery">
              otworzyć listę barier
            </Link>
            .
          </p>
        </div>
      ) : null}
      {route ? (
        <div className="space-y-2">
          <p
            className="text-sm font-semibold text-foreground"
            role="status"
            aria-live="polite"
          >
            {routingProfileLabel(activeProfile)}
            {" · "}
            {route.distance < 1000
              ? `${Math.round(route.distance)} m`
              : `${kilometers.format(route.distance / 1000)} km`}
            {" · "}około {Math.max(1, Math.round(route.duration / 60))} min
          </p>
          {route.notice ? (
            <p
              className="rounded-md border border-border bg-muted/40 p-3 text-sm text-foreground"
              role="status"
              aria-live="polite"
            >
              {route.notice}
            </p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full"
            onClick={clearRoute}
          >
            Wyczyść trasę
          </Button>
        </div>
      ) : null}
    </form>
  );
}
