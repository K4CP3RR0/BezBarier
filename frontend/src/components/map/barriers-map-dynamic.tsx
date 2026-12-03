"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { BarriersMapProps } from "./barriers-map";

const BarriersMap = dynamic(
  () => import("./barriers-map").then((m) => m.BarriersMap),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-[420px] w-full items-center justify-center rounded-lg border border-border/80 text-sm text-muted-foreground"
        role="status"
        aria-busy="true"
      >
        Ładowanie mapy…
      </div>
    ),
  },
);

/**
 * Client-only gate so Leaflet never initializes during SSR / first paint races
 * that reuse a DOM node still stamped with a previous map instance.
 */
export function BarriersMapDynamic(props: BarriersMapProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <div
        className="flex h-[420px] w-full items-center justify-center rounded-lg border border-border/80 text-sm text-muted-foreground"
        role="status"
        aria-busy="true"
      >
        Ładowanie mapy…
      </div>
    );
  }

  return <BarriersMap {...props} />;
}
