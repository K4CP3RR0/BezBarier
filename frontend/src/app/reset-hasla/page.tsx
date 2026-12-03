"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

function ResetHaslaContent() {
  const router = useRouter();
  const search = useSearchParams();
  const token = search.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (res.error) throw new Error(res.error.message ?? "Reset nieudany");
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd resetu");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-col px-6 py-16">
      <Link href="/" className="font-heading text-lg font-semibold">
        BezBarier
      </Link>
      <h1 className="mt-10 font-heading text-3xl font-semibold tracking-tight">
        Nowe hasło
      </h1>
      {!token ? (
        <p className="mt-4 text-sm text-destructive" role="alert">
          Brak tokenu w URL. Otwórz link z e-maila resetu hasła.
        </p>
      ) : (
        <form
          onSubmit={onSubmit}
          aria-busy={loading}
          className="mt-8 flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1 text-sm font-medium">
            Nowe hasło
            <input
              type="password"
              required
              minLength={8}
              className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              aria-describedby="reset-password-hint"
            />
            <span
              id="reset-password-hint"
              className="text-xs font-normal text-muted-foreground"
            >
              Minimum 8 znaków.
            </span>
          </label>
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={loading} className="w-full sm:w-auto">
            {loading ? "Zapisywanie…" : "Ustaw hasło"}
          </Button>
        </form>
      )}
    </main>
  );
}

export default function ResetHaslaPage() {
  return (
    <Suspense
      fallback={
        <p className="px-6 py-16 text-sm text-muted-foreground">Ładowanie…</p>
      }
    >
      <ResetHaslaContent />
    </Suspense>
  );
}
