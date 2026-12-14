import type { BarrierNearby } from "@/lib/api";
import type { Point, WalkingRoute } from "@/lib/walking-route";

const EARTH_M = 6371000;

function toRad(deg: number) {
  return (deg * Math.PI) / 180;
}

/** Approximate distance in meters between two WGS84 points. */
export function haversineMeters(a: Point, b: Point): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

function projectToSegment(p: Point, a: Point, b: Point) {
  // Local equirectangular projection around p for short city segments.
  const x = (lng: number) =>
    toRad(lng - p.lng) * Math.cos(toRad(p.lat)) * EARTH_M;
  const y = (lat: number) => toRad(lat - p.lat) * EARTH_M;
  const ax = x(a.lng);
  const ay = y(a.lat);
  const bx = x(b.lng);
  const by = y(b.lat);
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const fraction =
    len2 === 0 ? 0 : Math.max(0, Math.min(1, (-ax * dx - ay * dy) / len2));
  return {
    fraction,
    offset: Math.hypot(ax + fraction * dx, ay + fraction * dy),
  };
}

export function projectToRoute(point: Point, route: WalkingRoute) {
  let best: { offset: number; progress: number } | null = null;
  let progress = 0;
  for (let i = 1; i < route.points.length; i++) {
    const [aLat, aLng] = route.points[i - 1];
    const [bLat, bLng] = route.points[i];
    const a = { lat: aLat, lng: aLng };
    const b = { lat: bLat, lng: bLng };
    const segment = projectToSegment(point, a, b);
    const length = haversineMeters(a, b);
    if (!best || segment.offset < best.offset) {
      best = {
        offset: segment.offset,
        progress: progress + length * segment.fraction,
      };
    }
    progress += length;
  }
  return best;
}

/** Barriers within `radiusM` of the walking route polyline. */
export function barriersNearRoute(
  barriers: BarrierNearby[],
  route: WalkingRoute | null,
  radiusM = 40,
): Set<string> {
  const ids = new Set<string>();
  if (!route || route.points.length < 2) return ids;
  const pts = route.points.map(([lat, lng]) => ({ lat, lng }));
  for (const barrier of barriers) {
    const p = { lat: Number(barrier.lat), lng: Number(barrier.lng) };
    for (let i = 0; i < pts.length - 1; i++) {
      if (projectToSegment(p, pts[i], pts[i + 1]).offset <= radiusM) {
        ids.add(barrier.id);
        break;
      }
    }
  }
  return ids;
}
