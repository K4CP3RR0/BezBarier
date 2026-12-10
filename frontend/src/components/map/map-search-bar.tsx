"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { parsePoint, type Point } from "@/lib/walking-route";

type Place = Point & { id: number; label: string };

/** Top search — works with Nominatim via /api/place-search; coords always OK. */
export function MapSearchBar({
  onSelect,
  onFocus,
}: {
  onSelect: (place: Place) => void;
  onFocus?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const statusId = useId();
  const active = useRef<AbortController | null>(null);
  const [value, setValue] = useState("");
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [response, setResponse] = useState<{
    query: string;
    places: Place[];
    message: string;
    error?: boolean;
  } | null>(null);

  const query = value.trim();
  const current = response?.query === query ? response : null;
  const canSearch =
    query.length >= 3 && query.length <= 120 && !parsePoint(query);

  useEffect(() => () => active.current?.abort(), []);

  async function search() {
    const asPoint = parsePoint(query);
    if (asPoint) {
      onSelect({ id: 0, label: query, ...asPoint });
      setOpen(false);
      setResponse(null);
      return;
    }
    if (!canSearch || searching) return;
    const controller = new AbortController();
    active.current = controller;
    setSearching(true);
    setResponse(null);
    setOpen(true);
    try {
      const result = await fetch("/api/place-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(9000),
        ]),
      });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error);
      setResponse({
        query,
        places: data.places ?? [],
        message: data.places?.length
          ? `Wyniki: ${data.places.length}`
          : "Nie znaleziono miejsca.",
      });
    } catch {
      if (!controller.signal.aborted) {
        setResponse({
          query,
          places: [],
          message:
            "Wyszukiwanie niedostępne (Nominatim). Wpisz współrzędne albo spróbuj później.",
          error: true,
        });
      }
    } finally {
      if (active.current === controller) setSearching(false);
    }
  }

  function clear() {
    active.current?.abort();
    setValue("");
    setResponse(null);
    setOpen(false);
    inputRef.current?.focus();
  }

  return (
    <div className="relative w-full">
      <div className="flex min-h-12 items-center gap-2 rounded-full border border-border/80 bg-background px-3 shadow-lg">
        <Search className="size-5 shrink-0 text-foreground" aria-hidden />
        <label className="min-w-0 flex-1">
          <span className="sr-only">Szukaj miejsca na mapie</span>
          <input
            ref={inputRef}
            value={value}
            aria-controls={open ? listId : undefined}
            aria-expanded={open}
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-describedby={statusId}
            role="combobox"
            onFocus={() => {
              onFocus?.();
              if (current?.places.length) setOpen(true);
            }}
            onChange={(e) => {
              active.current?.abort();
              setSearching(false);
              setResponse(null);
              setValue(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void search();
              }
              if (e.key === "Escape") {
                setOpen(false);
                inputRef.current?.blur();
              }
            }}
            placeholder="Szukaj miejsca lub 53.12, 18.00"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="w-full bg-transparent py-3 text-base text-foreground outline-none placeholder:text-foreground/55 focus-visible:outline-none"
          />
        </label>
        {value ? (
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-full text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            onClick={clear}
            aria-label="Wyczyść wyszukiwanie"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
        <button
          type="button"
          className="min-h-11 rounded-full bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-ring"
          disabled={(!canSearch && !parsePoint(query)) || searching}
          aria-busy={searching}
          onClick={() => void search()}
        >
          {searching ? "Szukam…" : "Szukaj"}
        </button>
      </div>

      <p
        id={statusId}
        className="sr-only"
        role={current?.error ? "alert" : "status"}
        aria-live={current?.error ? "assertive" : "polite"}
      >
        {searching ? "Wyszukiwanie w toku" : (current?.message ?? "")}
      </p>

      {open && (searching || current) ? (
        <div
          id={listId}
          className="absolute inset-x-0 top-[calc(100%+0.35rem)] z-40 overflow-hidden rounded-2xl border border-border bg-background shadow-xl"
        >
          <p
            className="border-b border-border px-3 py-2 text-sm text-foreground"
            role={current?.error ? "alert" : "status"}
          >
            {searching ? "Szukam…" : current?.message}
          </p>
          {current && current.places.length > 0 ? (
            <ul role="listbox" aria-label="Wyniki wyszukiwania miejsc">
              {current.places.map((place) => (
                <li key={place.id} className="border-b border-border last:border-0">
                  <button
                    type="button"
                    role="option"
                    className="min-h-12 w-full px-3 py-3 text-left text-sm text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    onClick={() => {
                      onSelect(place);
                      setValue(place.label);
                      setOpen(false);
                      setResponse(null);
                    }}
                  >
                    {place.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
