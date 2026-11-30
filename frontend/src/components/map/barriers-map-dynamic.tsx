"use client";

import dynamic from "next/dynamic";
import type { BarriersMapProps } from "./barriers-map";

const BarriersMap = dynamic(
  () => import("./barriers-map").then((m) => m.BarriersMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] w-full items-center justify-center rounded-lg border border-border/80 text-sm text-muted-foreground">
        Ładowanie mapy…
      </div>
    ),
  },
);

export function BarriersMapDynamic(props: BarriersMapProps) {
  return <BarriersMap {...props} />;
}
