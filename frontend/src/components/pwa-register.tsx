"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Registers the shell service worker (production) and surfaces an accessible
 * update banner when a new SW is waiting — skipWaiting + reload, never stuck.
 */
export function PwaRegister() {
  const [updateReady, setUpdateReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const refreshingRef = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const onControllerChange = () => {
      if (refreshingRef.current) return;
      refreshingRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );

    let cancelled = false;
    let onVisibility: (() => void) | null = null;
    let onFocus: (() => void) | null = null;

    const trackWaiting = (registration: ServiceWorkerRegistration) => {
      registrationRef.current = registration;

      const onWaiting = (worker: ServiceWorker | null) => {
        if (!worker) return;
        // First install: activate immediately (no prior controller).
        if (!navigator.serviceWorker.controller) {
          worker.postMessage({ type: "SKIP_WAITING" });
          return;
        }
        setUpdateReady(true);
      };

      if (registration.waiting) onWaiting(registration.waiting);

      registration.addEventListener("updatefound", () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener("statechange", () => {
          if (installing.state === "installed") {
            onWaiting(registration.waiting);
          }
        });
      });
    };

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        if (cancelled) return;
        trackWaiting(registration);

        const check = () => {
          void registration.update().catch(() => undefined);
        };
        check();
        onVisibility = () => {
          if (document.visibilityState === "visible") check();
        };
        onFocus = check;
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("focus", onFocus);
      } catch {
        /* installable UX still works via manifest without SW */
      }
    };

    if (document.readyState === "complete") void register();
    else window.addEventListener("load", () => void register(), { once: true });

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
      if (onVisibility) {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      if (onFocus) {
        window.removeEventListener("focus", onFocus);
      }
    };
  }, []);

  function applyUpdate() {
    const waiting = registrationRef.current?.waiting;
    if (!waiting || busy) return;
    setBusy(true);
    waiting.postMessage({ type: "SKIP_WAITING" });
  }

  if (!updateReady) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-auto fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[70] flex items-center gap-2 rounded-2xl border border-border bg-background px-3 py-2 shadow-lg sm:inset-x-auto sm:right-4 sm:left-auto sm:max-w-sm"
    >
      <RefreshCw className="size-5 shrink-0 text-foreground" aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-foreground">
        Dostępna jest nowa wersja aplikacji.
      </p>
      <Button
        type="button"
        size="sm"
        className="min-h-11 shrink-0"
        disabled={busy}
        onClick={applyUpdate}
      >
        {busy ? "Odświeżam…" : "Odśwież aplikację"}
      </Button>
    </div>
  );
}
