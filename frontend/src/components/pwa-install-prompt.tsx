"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "bb-pwa-install-dismissed";

/** Mobile-first install banner (Chrome/Edge `beforeinstallprompt`). iOS uses Share → Ekran główny. */
export function PwaInstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    if (sessionStorage.getItem(DISMISS_KEY) === "1") return;

    function onPrompt(event: Event) {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setVisible(true);
    }

    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!visible || !deferred) return null;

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
      aria-label="Zainstaluj aplikację BezBarier"
      className="pointer-events-auto fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] flex items-center gap-2 rounded-2xl border border-border bg-background px-3 py-2 shadow-lg sm:inset-x-auto sm:right-4 sm:left-auto sm:max-w-sm"
    >
      <Download className="size-5 shrink-0 text-foreground" aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-foreground">
        Zainstaluj BezBarier na telefonie — szybszy dostęp do mapy.
      </p>
      <Button
        type="button"
        size="sm"
        className="min-h-11 shrink-0"
        disabled={busy}
        onClick={() => void install()}
      >
        {busy ? "…" : "Instaluj"}
      </Button>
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
