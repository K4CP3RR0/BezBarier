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

function distToSegmentMeters(p: Point, a: Point, b: Point): number {
  // Local equirectangular projection around p for short city segments.
  const x = (lng: number, lat: number) =>
    toRad(lng - p.lng) * Math.cos(toRad(p.lat)) * EARTH_M;
  const y = (lat: number) => toRad(lat - p.lat) * EARTH_M;
  const px = 0;
  const py = 0;
  const ax = x(a.lng, a.lat);
  const ay = y(a.lat);
  const bx = x(b.lng, b.lat);
  const by = y(b.lat);
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1) return haversineMeters(p, a);
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  return Math.hypot(px - qx, py - qy);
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
      if (distToSegmentMeters(p, pts[i], pts[i + 1]) <= radiusM) {
        ids.add(barrier.id);
        break;
      }
    }
  }
  return ids;
}
