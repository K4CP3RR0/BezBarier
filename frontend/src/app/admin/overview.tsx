"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CircleAlert,
  CircleCheck,
  Flag,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";

const cards = [
  {
    key: "reported",
    label: "Nowe zgłoszenia",
    icon: Flag,
    accent: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  },
  {
    key: "disputed",
    label: "Sporne bariery",
    icon: CircleAlert,
    accent: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  },
  {
    key: "resolved",
    label: "Rozwiązane bariery",
    icon: CircleCheck,
    accent:
      "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  },
  {
    key: "blocked",
    label: "Zablokowane konta",
    icon: LockKeyhole,
    accent:
      "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
  },
] as const;

export type OverviewFilter = (typeof cards)[number]["key"];
type Counts = Record<OverviewFilter, number>;

export function AdminOverview({
  revision,
  activeFilter,
  onFilter,
  disabled,
}: {
  revision: number;
  activeFilter?: OverviewFilter;
  onFilter: (filter: OverviewFilter) => void;
  disabled: boolean;
}) {
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{
    revision: number;
    refresh: number;
    counts?: Counts;
  }>();
  const pending = result?.revision !== revision || result.refresh !== refresh;

  useEffect(() => {
    const request = new AbortController();
    apiFetch<Counts>("/admin/overview", {
      signal: request.signal,
      cache: "no-store",
    })
      .then((counts) => {
        if (!request.signal.aborted) setResult({ revision, refresh, counts });
      })
      .catch(() => {
        if (!request.signal.aborted) setResult({ revision, refresh });
      });
    return () => request.abort();
  }, [revision, refresh]);

  return (
    <section aria-labelledby="admin-overview-title" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="admin-overview-title"
          className="font-heading text-xl font-semibold"
        >
          Przegląd moderacji
        </h2>
        <Button
          type="button"
          variant="outline"
          onClick={() => setRefresh(refresh + 1)}
          disabled={pending}
        >
          <RefreshCw
            aria-hidden
            className={pending ? "motion-safe:animate-spin" : undefined}
          />{" "}
          Odśwież liczniki
        </Button>
      </div>
      <div
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-busy={pending}
      >
        {cards.map(({ key, label, icon: Icon, accent }) => (
          <button
            type="button"
            key={key}
            aria-pressed={activeFilter === key}
            disabled={disabled}
            onClick={() => onFilter(key)}
            className="group rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition hover:border-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-muted disabled:opacity-60"
          >
            <span className="flex items-start justify-between gap-2">
              <span className={`rounded-xl p-2.5 ${accent}`}>
                <Icon aria-hidden className="size-5" />
              </span>
              <ArrowUpRight
                aria-hidden
                className="size-4 text-muted-foreground"
              />
            </span>
            <span className="mt-4 block font-heading text-3xl font-semibold tabular-nums">
              {pending ? "…" : (result.counts?.[key] ?? "—")}
            </span>
            <span className="mt-1 block text-sm font-medium">{label}</span>
          </button>
        ))}
      </div>
      {!pending && !result.counts && (
        <p role="status" className="text-sm text-muted-foreground">
          Liczniki są chwilowo niedostępne.
        </p>
      )}
    </section>
  );
}
