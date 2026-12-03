"use client";

import dynamic from "next/dynamic";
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

/** Leaflet only on the client — BarriersMap itself gates MapContainer after mount. */
export function BarriersMapDynamic(props: BarriersMapProps) {
  return <BarriersMap {...props} />;
}
