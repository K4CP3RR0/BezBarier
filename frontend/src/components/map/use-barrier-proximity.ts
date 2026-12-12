"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { getNearbyBarriers, type BarrierNearby } from "@/lib/api";
import { haversineMeters, projectToRoute } from "@/lib/route-proximity";
import type { Point, WalkingRoute } from "@/lib/walking-route";

const ALERT_RADIUS = 100;
const LOOKUP_RADIUS = 160;
const MAX_GPS_ERROR = 35;
const ROUTE_CORRIDOR = 20;
const ALERT_PAUSE = 15_000;
const REFRESH_INTERVAL = 30_000;

export type NearbyAlert = {
  barrier: BarrierNearby;
  distance: number;
  kind: "ahead" | "nearby";
};

export function useBarrierProximity(
  accountId: string | null,
  route: WalkingRoute | null,
  canShow: boolean,
) {
  const [entry, setEntry] = useState<{
    accountId: string;
    alert: NearbyAlert;
  } | null>(null);
  const showing = useRef<BarrierNearby | null>(null);
  const nextAlertAt = useRef(0);
  const evaluate = useEffectEvent(
    (latest: Point, candidates: BarrierNearby[], seen: Set<string>) => {
      if (!canShow && !showing.current) return null;
      const position = route && projectToRoute(latest, route);
      const following =
        position && position.offset <= ROUTE_CORRIDOR ? position : null;
      let closest: NearbyAlert | null = null;
      for (const barrier of candidates) {
        if (
          (seen.has(barrier.id) && showing.current?.id !== barrier.id) ||
          barrier.status_code === "RESOLVED" ||
          (barrier.expires_at && Date.parse(barrier.expires_at) <= Date.now())
        )
          continue;
        const point = { lat: Number(barrier.lat), lng: Number(barrier.lng) };
        const direct = haversineMeters(latest, point);
        if (!Number.isFinite(direct) || direct > ALERT_RADIUS) continue;
        const projected =
          following && route ? projectToRoute(point, route) : null;
        const ahead =
          projected && following && projected.offset <= ROUTE_CORRIDOR
            ? projected.progress - following.progress
            : null;
        if (ahead !== null && ahead < -10) continue;
        if (ahead !== null && ahead > ALERT_RADIUS) continue;
        const onApproach = ahead !== null && ahead >= 10;
        const kind = onApproach ? "ahead" : "nearby";
        // When following a route, side streets only interrupt for very close barriers.
        if (following && kind === "nearby" && direct > 30) continue;
        const candidate: NearbyAlert = {
          barrier,
          distance: onApproach ? ahead : direct,
          kind,
        };
        if (showing.current?.id === barrier.id) return candidate;
        if (
          !closest ||
          (candidate.kind === closest.kind &&
            candidate.distance < closest.distance) ||
          (candidate.kind === "ahead" && closest.kind === "nearby")
        )
          closest = candidate;
      }
      return showing.current ? null : closest;
    },
  );

  useEffect(() => {
    if (!accountId || !navigator.geolocation) return;
    let active = true;
    let pending = false;
    let latest: Point | null = null;
    let lastLookup: { point: Point; at: number } | null = null;
    let candidates: BarrierNearby[] = [];
    const key = "bezbarier:proximity:" + accountId;
    const seen = new Set<string>();
    try {
      const entries: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (Array.isArray(entries))
        entries.forEach((id) => {
          if (typeof id === "string") seen.add(id);
        });
    } catch {
      // The current mount still deduplicates when storage is disabled.
    }

    function showClosest() {
      if (
        !active ||
        !latest ||
        (!showing.current && Date.now() < nextAlertAt.current)
      )
        return;
      const closest = evaluate(latest, candidates, seen);
      if (!closest) {
        if (showing.current) {
          showing.current = null;
          nextAlertAt.current = Date.now() + ALERT_PAUSE;
          setEntry(null);
        }
        return;
      }
      if (showing.current) {
        setEntry({ accountId: accountId!, alert: closest });
        return;
      }
      seen.add(closest.barrier.id);
      showing.current = closest.barrier;
      try {
        sessionStorage.setItem(key, JSON.stringify([...seen]));
      } catch {
        // Storage is optional.
      }
      setEntry({ accountId: accountId!, alert: closest });
    }

    const watch = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        if (!active) return;
        if (coords.accuracy > MAX_GPS_ERROR) {
          latest = null;
          return;
        }
        latest = { lat: coords.latitude, lng: coords.longitude };
        showClosest();
        const now = Date.now();
        if (
          pending ||
          (lastLookup &&
            now - lastLookup.at < REFRESH_INTERVAL &&
            haversineMeters(lastLookup.point, latest) < 30)
        )
          return;

        const point = latest;
        pending = true;
        lastLookup = { point, at: now };
        try {
          const rows = await getNearbyBarriers(
            point.lat,
            point.lng,
            LOOKUP_RADIUS,
          );
          if (!active) return;
          candidates = rows;
          showClosest();
        } catch {
          // The normal map remains available if a proximity lookup fails.
        } finally {
          pending = false;
        }
      },
      () => {
        latest = null;
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );

    return () => {
      active = false;
      showing.current = null;
      navigator.geolocation.clearWatch(watch);
    };
  }, [accountId]);

  function dismiss() {
    showing.current = null;
    nextAlertAt.current = Date.now() + ALERT_PAUSE;
    setEntry(null);
  }

  return {
    alert: entry?.accountId === accountId ? (entry?.alert ?? null) : null,
    dismiss,
  };
}
