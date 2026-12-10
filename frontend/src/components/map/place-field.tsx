"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { parsePoint, type Point } from "@/lib/walking-route";

type Place = Point & { id: number; label: string };

export function PlaceField({ label, value, onChange, onSelect }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSelect: (place: Place) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const activeSearch = useRef<AbortController | null>(null);
  const [searching, setSearching] = useState(false);
  const [response, setResponse] = useState<{ query: string; places: Place[]; message: string; error?: boolean } | null>(null);
  const query = value.trim();
  const current = response?.query === query ? response : null;
  const canSearch = query.length >= 3 && query.length <= 120 && !parsePoint(query);

  useEffect(() => () => activeSearch.current?.abort(), []);

  async function search() {
    if (!canSearch || searching) return;
    const controller = new AbortController();
    activeSearch.current = controller;
    setSearching(true);
    setResponse(null);
    try {
      const result = await fetch("/api/place-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
      });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error);
      setResponse({
        query, places: data.places,
        message: data.places.length ? `Liczba wyników: ${data.places.length}` : "Nie znaleziono miejsca.",
      });
    } catch {
      if (!controller.signal.aborted) {
        setResponse({ query, places: [], message: "Wyszukiwanie jest niedostępne. Ponów próbę lub wpisz współrzędne.", error: true });
      }
    } finally {
      if (activeSearch.current === controller) setSearching(false);
    }
  }

  return (
    <div className="space-y-2">
      <label className="flex flex-col gap-1 text-sm font-medium">
        {label}
        <input
          ref={input}
          value={value}
          onChange={(event) => {
          activeSearch.current?.abort();
          activeSearch.current = null;
          setSearching(false);
          setResponse(null);
          onChange(event.target.value);
        }} onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing && canSearch) {
            event.preventDefault();
            void search();
          }
        }} maxLength={120} placeholder="Adres, miejsce lub współrzędne"
          autoComplete="street-address"
          className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base font-normal" />
      </label>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11"
        disabled={!canSearch || searching}
        aria-busy={searching}
        onClick={() => void search()}
      >
        {searching ? "Szukam…" : `Szukaj miejsca (${label.toLowerCase()})`}
      </Button>
      <p
        className={
          current || searching ? "text-sm text-foreground/85" : "sr-only"
        }
        role={current?.error ? "alert" : "status"}
      >
        {searching ? "Wyszukiwanie…" : current?.message}
      </p>
      {current && current.places.length > 0 && (
        <ul
          className="grid gap-1 rounded-md border border-border p-1"
          aria-label={`Wyniki wyszukiwania: ${label}`}
        >
          {current.places.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                className="min-h-11 w-full rounded px-2 py-2 text-left text-sm text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => {
                  onSelect(place);
                  setResponse(null);
                  input.current?.focus();
                }}
              >
                {place.label}
              </button>
            </li>
          ))}
        </ul>
      )}

    </div>
  );
}
