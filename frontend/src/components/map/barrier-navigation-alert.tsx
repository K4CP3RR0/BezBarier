"use client";

import {
  ArrowUp,
  Check,
  CircleSlash,
  Footprints,
  MapPin,
  TriangleAlert,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { NearbyAlert } from "./use-barrier-proximity";

export function BarrierNavigationAlert({
  alert,
  busy,
  onVote,
  onDetails,
  onDismiss,
}: {
  alert: NearbyAlert;
  busy: boolean;
  onVote: (action: "CONFIRM" | "DENY") => void;
  onDetails: () => void;
  onDismiss: () => void;
}) {
  const { barrier, distance, kind } = alert;
  const ahead = kind === "ahead";
  const rounded = Math.round(distance / 10) * 10;
  const distanceLabel = rounded < 10 ? "< 10 m" : `${rounded} m`;
  const urgent = distance <= 25;

  return (
    <aside
      aria-labelledby="barrier-navigation-heading"
      className="pointer-events-auto overflow-hidden rounded-3xl border border-slate-700 bg-slate-950 text-white shadow-2xl shadow-slate-950/40"
    >
      <div
        className={`flex items-center justify-between gap-2 px-4 py-1 text-slate-950 ${urgent ? "bg-orange-300" : "bg-amber-300"}`}
      >
        <p className="flex items-center gap-2 text-sm font-bold">
          <TriangleAlert aria-hidden className="size-4 shrink-0" />
          {ahead ? "Ostrzeżenie na trasie" : "Uwaga w pobliżu"}
        </p>
        <Button
          type="button"
          className="size-11 hover:bg-black/10 focus-visible:ring-slate-950"
          variant="ghost"
          size="icon"
          aria-label="Zamknij ostrzeżenie"
          onClick={onDismiss}
        >
          <X aria-hidden />
        </Button>
      </div>
      <div className="p-3 sm:p-4">
        <p className="sr-only" role="status">
          {ahead ? "Bariera przed Tobą" : "Bariera w pobliżu"}.{" "}
          {barrier.category_name}.
        </p>
        <div className="flex items-center gap-3">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-slate-800 text-amber-200">
            {ahead ? (
              <ArrowUp aria-hidden className="size-7" />
            ) : (
              <Footprints aria-hidden className="size-6" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-2xl leading-none font-bold tabular-nums sm:text-3xl">
              <span className="text-sm font-medium text-slate-200">
                {ahead ? "Za ok. " : rounded >= 10 ? "Ok. " : ""}
              </span>
              {distanceLabel}
            </p>
            <h2
              id="barrier-navigation-heading"
              className="mt-1 break-words text-base font-semibold"
            >
              {barrier.category_name}
            </h2>
          </div>
        </div>
        {barrier.description && (
          <p className="mt-2 line-clamp-2 text-sm text-slate-200">
            {barrier.description}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            size="lg"
            className="min-h-11 bg-white text-slate-950 hover:bg-slate-200 focus-visible:ring-white"
            onClick={onDetails}
          >
            <MapPin aria-hidden /> Szczegóły
          </Button>
          <Button
            type="button"
            size="lg"
            className="min-h-11 border-slate-500 bg-transparent text-white hover:bg-slate-800 hover:text-white focus-visible:ring-white"
            variant="outline"
            disabled={busy}
            onClick={() => onVote("CONFIRM")}
          >
            <Check aria-hidden /> Nadal jest
          </Button>
          <Button
            type="button"
            size="lg"
            className="min-h-11 border-slate-500 bg-transparent text-white hover:bg-slate-800 hover:text-white focus-visible:ring-white"
            variant="outline"
            disabled={busy}
            onClick={() => onVote("DENY")}
          >
            <CircleSlash aria-hidden /> Już jej nie ma
          </Button>
        </div>
      </div>
    </aside>
  );
}
