"use client";

import dynamic from "next/dynamic";
import type { BarriersMapProps } from "./barriers-map";
import { cn } from "@/lib/utils";

const BarriersMap = dynamic(
  () => import("./barriers-map").then((m) => m.BarriersMap),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-full min-h-[420px] w-full items-center justify-center bg-muted/40 text-sm text-muted-foreground"
        role="status"
        aria-busy="true"
      >
        Ładowanie mapy…
      </div>
    ),
  },
);

/** Leaflet only on the client — BarriersMap itself gates MapContainer after mount. */
export function BarriersMapDynamic({
  className,
  ...props
}: BarriersMapProps) {
  return <BarriersMap {...props} className={cn(className)} />;
}
