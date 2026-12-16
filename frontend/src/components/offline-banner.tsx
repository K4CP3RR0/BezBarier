"use client";

import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

/** Live offline strip — mapa/tiles mogą działać z SW, auth/POST nie. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[65] flex justify-center px-3 pt-[max(0.5rem,env(safe-area-inset-top))]"
    >
      <p className="pointer-events-auto flex max-w-lg items-center gap-2 rounded-full border border-border bg-background px-3 py-2 text-sm text-foreground shadow-md">
        <WifiOff className="size-4 shrink-0" aria-hidden />
        Tryb offline — mapa i zapisane bariery mogą działać; logowanie i zgłoszenia wymagają sieci.
      </p>
    </div>
  );
}