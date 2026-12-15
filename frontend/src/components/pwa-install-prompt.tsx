"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "bb-pwa-install-dismissed";

function isIosDevice() {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua);
  const iPadOs =
    window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
  return iOS || iPadOs;
}

function isStandaloneDisplay() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari legacy
    ("standalone" in window.navigator &&
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone))
  );
}

/** Mobile-first install banner (Chrome/Edge `beforeinstallprompt`). iOS: Share → Ekran główny. */
export function PwaInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [visible, setVisible] = useState(false);
  const [iosHint, setIosHint] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isStandaloneDisplay()) return;
    if (sessionStorage.getItem(DISMISS_KEY) === "1") return;

    function onPrompt(event: Event) {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setIosHint(false);
      setVisible(true);
    }

    window.addEventListener("beforeinstallprompt", onPrompt);

    // iOS has no beforeinstallprompt — show Share → home-screen tip once.
    if (isIosDevice()) {
      setIosHint(true);
      setVisible(true);
    }

    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!visible) return null;
  if (!deferred && !iosHint) return null;

  async function install() {
    if (!deferred || busy) return;
    setBusy(true);
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } finally {
      setDeferred(null);
      setVisible(false);
      setBusy(false);
    }
  }

  function dismiss() {
    sessionStorage.setItem(DISMISS_KEY, "1");
    setVisible(false);
  }

  return (
    <div
      role="region"
      aria-label={
        iosHint
          ? "Dodaj BezBarier do ekranu początkowego"
          : "Zainstaluj aplikację BezBarier"
      }
      className="pointer-events-auto fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] flex items-center gap-2 rounded-2xl border border-border bg-background px-3 py-2 shadow-lg sm:inset-x-auto sm:right-4 sm:left-auto sm:max-w-sm"
    >
      {iosHint ? (
        <Share className="size-5 shrink-0 text-foreground" aria-hidden />
      ) : (
        <Download className="size-5 shrink-0 text-foreground" aria-hidden />
      )}
      <p className="min-w-0 flex-1 text-sm text-foreground">
        {iosHint ? (
          <>
            Na iPhonie:{" "}
            <span className="font-medium">Udostępnij</span> →{" "}
            <span className="font-medium">Dodaj do ekranu początkowego</span>.
          </>
        ) : (
          <>Zainstaluj BezBarier na telefonie — szybszy dostęp do mapy.</>
        )}
      </p>
      {!iosHint ? (
        <Button
          type="button"
          size="sm"
          className="min-h-11 shrink-0"
          disabled={busy}
          onClick={() => void install()}
        >
          {busy ? "…" : "Instaluj"}
        </Button>
      ) : null}
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-11 shrink-0"
        aria-label="Zamknij prośbę o instalację"
        onClick={dismiss}
      >
        <X className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
