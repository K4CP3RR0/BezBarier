"use client";

import { useEffect, useRef, useState } from "react";
import { getNearbyBarriers, type BarrierNearby } from "@/lib/api";
import { haversineMeters } from "@/lib/route-proximity";
import type { Point } from "@/lib/walking-route";

const ALERT_RADIUS = 50;
const LOOKUP_RADIUS = 120;
const REFRESH_INTERVAL = 30_000;

type NearbyAlert = { barrier: BarrierNearby; distance: number };

export function useBarrierProximity(accountId: string | null) {
  const [alert, setAlert] = useState<NearbyAlert | null>(null);
  const showing = useRef<string | null>(null);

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
      if (!active || !latest || showing.current) return;
      let closest: NearbyAlert | null = null;
      for (const barrier of candidates) {
        if (
          seen.has(barrier.id) ||
          barrier.status_code === "RESOLVED" ||
          (barrier.expires_at && Date.parse(barrier.expires_at) <= Date.now())
        )
          continue;
        const distance = haversineMeters(latest, {
          lat: Number(barrier.lat),
          lng: Number(barrier.lng),
        });
        if (
          distance <= ALERT_RADIUS &&
          (!closest || distance < closest.distance)
        ) {
          closest = { barrier, distance };
        }
      }
      if (!closest) return;
      seen.add(closest.barrier.id);
      showing.current = closest.barrier.id;
      try {
        sessionStorage.setItem(key, JSON.stringify([...seen]));
      } catch {
        // Storage is optional.
      }
      setAlert(closest);
    }

    const watch = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        if (!active) return;
        if (coords.accuracy > ALERT_RADIUS) {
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
    setAlert(null);
  }

  return { alert, dismiss };
}
