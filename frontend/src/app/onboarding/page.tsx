"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ProfileRoles } from "@/components/ui/profile-roles";
import { Button } from "@/components/ui/button";
import { getMyRoles, getRoles, setPrimaryRole, type AppRole } from "@/lib/api";
import { getReturnPath } from "@/lib/return-path";
import { RequireAuth } from "@/require-auth";

export default function OnboardingPage() {
  return (
    <Suspense fallback={<p className="p-6" role="status">Ładowanie…</p>}>
      <OnboardingGate />
    </Suspense>
  );
}

function OnboardingGate() {
  const search = useSearchParams();
  const next = getReturnPath(search.get("next"));
  return (
    <RequireAuth next={`/onboarding?next=${encodeURIComponent(next)}`}>
      <ProfileSelection next={next} />
    </RequireAuth>
  );
}

function ProfileSelection({ next }: { next: string }) {
  const router = useRouter();
  const [roles, setRoles] = useState<AppRole[] | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getRoles(), getMyRoles()])
      .then(([available, assigned]) => {
        if (cancelled) return;
        setRoles(available);
        setSelected(assigned.find((role) => role.isPrimary)?.code ?? "");
      })
      .catch(() => {
        if (!cancelled) setError("Nie udało się wczytać profili.");
      });
    return () => { cancelled = true; };
  }, [attempt]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roles?.some((role) => role.code === selected) || saving) return;
    setSaving(true);
    setError("");
    try {
      await setPrimaryRole(selected);
      router.replace(next);
    } catch {
      setError("Nie udało się zapisać profilu. Spróbuj ponownie.");
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12 sm:py-20">
      <Link href="/" className="font-heading text-lg font-semibold">BezBarier</Link>
      <h1 className="mt-8 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
        Wybierz swój profil
      </h1>
      <p className="mt-3 text-muted-foreground">Możesz go później zmienić w ustawieniach profilu.</p>
      {error && <p className="mt-5 text-sm text-destructive" role="alert">{error}</p>}
      {roles === null && (error ? (
        <Button className="mt-4" variant="outline" onClick={() => {
          setError("");
          setAttempt(attempt + 1);
        }}>Spróbuj ponownie</Button>
      ) : <p className="mt-5" role="status">Ładowanie profili…</p>)}
      {roles?.length === 0 && <p className="mt-5" role="status">Brak dostępnych profili.</p>}
      {roles && roles.length > 0 && (
        <form onSubmit={save} className="mt-8">
          <ProfileRoles roles={roles} value={selected} onChange={setSelected} disabled={saving} />
          <Button type="submit" size="lg" className="mt-6 w-full sm:w-auto" disabled={!selected || saving}>
            {saving ? "Zapisywanie…" : "Zapisz i przejdź dalej"}
          </Button>
        </form>
      )}
    </main>
  );
}
