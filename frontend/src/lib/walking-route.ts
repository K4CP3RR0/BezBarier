import type { RoutingProfile } from "@/lib/routing-profile";

export type Point = { lat: number; lng: number };

export type WalkingRoute = {
  points: [number, number][];
  distance: number;
  duration: number;
  profile?: RoutingProfile;
  notice?: string | null;
};

export function parsePoint(value: string): Point | null {
  const parts = value.split(",").map((part) => part.trim());
  if (parts.length !== 2 || parts.some((part) => !/^-?\d+(?:\.\d+)?$/.test(part)))
    return null;
  const [lat, lng] = parts.map(Number);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

type OsrmResponse = {
  code?: string;
  routes?: Array<{
    distance?: unknown;
    duration?: unknown;
    geometry?: { type?: string; coordinates?: unknown };
  }>;
};

export function decodeWalkingRoute(
  result: OsrmResponse,
  extras?: { profile?: RoutingProfile; notice?: string | null },
): WalkingRoute {
  const route = result.routes?.[0];
  if (result.code !== "Ok" || !route) {
    throw new Error("Nie znaleziono trasy pieszej między tymi punktami.");
  }

  const coordinates = route.geometry?.coordinates;
  const { distance, duration } = route;
  if (
    route.geometry?.type !== "LineString" ||
    !Array.isArray(coordinates) ||
    coordinates.length < 2 ||
    !coordinates.every(
      (point) =>
        Array.isArray(point) &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1]) &&
        Math.abs(point[0]) <= 180 &&
        Math.abs(point[1]) <= 90,
    ) ||
    typeof distance !== "number" ||
    !Number.isFinite(distance) ||
    distance < 0 ||
    typeof duration !== "number" ||
    !Number.isFinite(duration) ||
    duration < 0
  ) {
    throw new Error("Usługa zwróciła nieprawidłowe dane trasy.");
  }

  return {
    points: coordinates.map(([lng, lat]) => [lat, lng]),
    distance,
    duration,
    profile: extras?.profile,
    notice: extras?.notice ?? null,
  };
}

export async function getWalkingRoute(
  start: Point,
  end: Point,
  profile: RoutingProfile = "foot",
): Promise<WalkingRoute> {
  const response = await fetch("/api/walking-route", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ start, end, profile }),
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error ?? "Nie udało się wyznaczyć trasy.");
  }
  return result;
}
