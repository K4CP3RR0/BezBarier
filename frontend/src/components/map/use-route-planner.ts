"use client";

import { useState } from "react";
import {
  routingProfileForRole,
  type RoutingProfile,
} from "@/lib/routing-profile";
import {
  getWalkingRoute,
  parsePoint,
  type Point,
  type WalkingRoute,
} from "@/lib/walking-route";

const labels = { start: "Start", end: "Cel" } as const;
export type RouteEndpoint = keyof typeof labels;
export { labels as routeEndpointLabels };

export function formatRoutePoint({ lat, lng }: Point) {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

export function useRoutePlanner(
  position: Point | null,
  /** Primary accessibility role code (WHEELCHAIR → wheelchair OSRM). */
  roleCode: string | null = null,
) {
  const [values, setValues] = useState<
    Record<RouteEndpoint, { label: string; point: Point | null }>
  >({
    start: { label: "", point: null },
    end: { label: "", point: null },
  });
  const [picking, setPicking] = useState<RouteEndpoint | null>(null);
  const [route, setRoute] = useState<WalkingRoute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [activeProfile, setActiveProfile] = useState<RoutingProfile>(
    routingProfileForRole(roleCode),
  );

  const start = values.start.point;
  const end = values.end.point;
  const routingProfile = routingProfileForRole(roleCode);

  function change(
    endpoint: RouteEndpoint,
    label: string,
    point = parsePoint(label),
  ) {
    setValues((previous) => ({
      ...previous,
      [endpoint]: { label, point },
    }));
    setRoute(null);
    setError("");
  }

  /** Applies map pick; returns which endpoint was set (for chaining start→end). */
  function applyPick(point: Point): RouteEndpoint | null {
    if (!picking) return null;
    const which = picking;
    change(which, formatRoutePoint(point), point);
    setPicking(null);
    return which;
  }

  function useMyLocationAsStart() {
    if (!position) return;
    change("start", formatRoutePoint(position), position);
    setPicking(null);
  }

  function clearRoute() {
    setPicking(null);
    setRoute(null);
    setError("");
    setValues({
      start: { label: "", point: null },
      end: { label: "", point: null },
    });
  }

  async function plan() {
    if (busy) return;
    if (!start || !end) {
      setError(
        "Wybierz oba miejsca z wyników, wskaż je na mapie lub wpisz współrzędne.",
      );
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
      const next = await getWalkingRoute(start, end, routingProfile);
      setActiveProfile(next.profile ?? routingProfile);
      setRoute(next);
    } catch (cause) {
      setError(
        cause instanceof Error && cause.name === "Error"
          ? cause.message
          : "Nie udało się wyznaczyć trasy. Spróbuj ponownie.",
      );
    } finally {
      setBusy(false);
    }
  }

  return {
    values,
    change,
    picking,
    setPicking,
    route,
    busy,
    error,
    setError,
    start,
    end,
    plan,
    applyPick,
    useMyLocationAsStart,
    clearRoute,
    roleCode,
    routingProfile,
    activeProfile,
  };
}
