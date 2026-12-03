"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { getMyRoles } from "@/lib/api";
import { getReturnPath } from "@/lib/return-path";

function LogowanieContent() {
  const search = useSearchParams();
  const next = getReturnPath(search.get("next"));
  const onboarding = `/onboarding?next=${encodeURIComponent(next)}`;

  const [mode, setMode] = useState<"login" | "register" | "reset">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === "reset") {
        const res = await authClient.requestPasswordReset({
          email,
          redirectTo: `${window.location.origin}/reset-hasla`,
        });
        if (res.error) throw new Error(res.error.message ?? "Reset nieudany");
        setInfo(
          "Jeśli konto istnieje, wysłaliśmy link do resetu hasła na podany e-mail.",
        );
        return;
      }

      if (mode === "register") {
        const res = await authClient.signUp.email({
          name: name.trim() || email,
          email,
          password,
          callbackURL: `${window.location.origin}/`,
        });
        if (res.error)
          throw new Error(res.error.message ?? "Rejestracja nieudana");
        setInfo(
          "Konto utworzone. Sprawdź e-mail z linkiem weryfikacji.",
        );
        // Full navigation so RequireAuth reads a fresh session (soft push bounced back here).
        window.location.assign(onboarding);
      } else {
        const res = await authClient.signIn.email({ email, password });
        if (res.error)
          throw new Error(res.error.message ?? "Logowanie nieudane");
        const roles = await getMyRoles().catch(() => []);
        const target = roles.some((role) => role.isPrimary) ? next : onboarding;
        // Full navigation avoids session-atom race: soft router.push hit /mapa
        // while session was still null and RequireAuth sent the user back to login.
        window.location.assign(target);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd auth");
    } finally {
      setLoading(false);
    }
  }

  const title =
    mode === "login"
      ? "Zaloguj się"
      : mode === "register"
        ? "Załóż konto"
        : "Reset hasła";

  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-col px-6 py-16">
      <a
        href="#logowanie-form"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:underline"
      >
        Przejdź do formularza
      </a>
      <Link
        href="/"
        className="font-heading text-lg font-semibold text-foreground"
      >
        BezBarier — strona główna
      </Link>
      <h1 className="mt-10 font-heading text-3xl font-semibold tracking-tight">
        {title}
      </h1>
      <p id="logowanie-lead" className="mt-2 text-sm text-muted-foreground">
        Mapa i zgłoszenia wymagają konta.
      </p>

      <form
        id="logowanie-form"
        aria-busy={loading}
        aria-describedby="logowanie-lead"
        onSubmit={onSubmit}
        className="mt-8 flex flex-col gap-4"
      >
        {mode === "register" ? (
          <label className="flex flex-col gap-1 text-sm font-medium">
            Imię
            <input
              className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          </label>
        ) : null}

        <label className="flex flex-col gap-1 text-sm font-medium">
          Email
          <input
            type="email"
            required
            className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>

        {mode !== "reset" ? (
          <label className="flex flex-col gap-1 text-sm font-medium">
            Hasło
            <input
              type="password"
              required
              minLength={8}
              className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              aria-describedby="password-hint"
            />
            <span id="password-hint" className="text-xs font-normal text-muted-foreground">
              Minimum 8 znaków.
            </span>
          </label>
        ) : null}

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        {info ? (
          <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
            {info}
          </p>
        ) : null}

        <Button type="submit" size="lg" disabled={loading} className="w-full sm:w-auto">
          {loading
            ? "Chwila…"
            : mode === "login"
              ? "Zaloguj"
              : mode === "register"
                ? "Zarejestruj"
                : "Wyślij link resetu"}
        </Button>
      </form>

      <nav
        className="mt-6 flex flex-col gap-3 text-sm"
        aria-label="Inne opcje konta"
      >
        {mode !== "login" ? (
          <button
            type="button"
            className="min-h-11 rounded-md text-left text-foreground underline underline-offset-4"
            onClick={() => setMode("login")}
          >
            Wróć do logowania
          </button>
        ) : null}
        {mode === "login" ? (
          <>
            <button
              type="button"
              className="min-h-11 rounded-md text-left text-foreground underline underline-offset-4"
              onClick={() => setMode("register")}
            >
              Nie masz konta? Zarejestruj się
            </button>
            <button
              type="button"
              className="min-h-11 rounded-md text-left text-foreground underline underline-offset-4"
              onClick={() => setMode("reset")}
            >
              Nie pamiętam hasła
            </button>
          </>
        ) : null}
      </nav>
    </main>
  );
}

export default function LogowaniePage() {
  return (
    <Suspense
      fallback={
        <p className="px-6 py-16 text-sm text-muted-foreground">Ładowanie…</p>
      }
    >
      <LogowanieContent />
    </Suspense>
  );
}
