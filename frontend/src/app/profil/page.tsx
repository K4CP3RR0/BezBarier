"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ProfileRoles } from "@/components/ui/profile-roles";
import { Button } from "@/components/ui/button";
import { RequireAuth } from "@/require-auth";
import { authClient } from "@/lib/auth-client";
import {
  getMyRoles,
  getRoles,
  setPrimaryRole,
  type AppRole,
  type MyRole,
} from "@/lib/api";

export default function ProfilPage() {
  return (
    <Suspense
      fallback={
        <p className="px-6 py-16 text-sm text-muted-foreground">
          Sprawdzam sesję…
        </p>
      }
    >
      <RequireAuth next="/profil">
        <ProfilInner />
      </RequireAuth>
    </Suspense>
  );
}

function ProfilInner() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [allRoles, setAllRoles] = useState<AppRole[]>([]);
  const [mine, setMine] = useState<MyRole[]>([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([getRoles(), getMyRoles()])
      .then(([roles, my]) => {
        setAllRoles(roles);
        setMine(my);
        const primary = my.find((r) => r.isPrimary);
        setSelected(primary?.code ?? "");
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Błąd ról"),
      );
  }, []);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const updated = await setPrimaryRole(selected);
      setMine(updated);
      setInfo("Zapisano rolę główną.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-col px-6 py-16">
      <div className="flex items-center justify-between gap-4">
        <Link href="/mapa" className="font-heading text-lg font-semibold">
          BezBarier — mapa
        </Link>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={async () => {
            await authClient.signOut();
            router.replace("/logowanie");
          }}
        >
          Wyloguj
        </Button>
      </div>

      <h1 className="mt-10 font-heading text-3xl font-semibold tracking-tight">
        Profil
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Zalogowano jako {session?.user.email}
      </p>

      <form
        onSubmit={onSave}
        aria-busy={busy}
        className="mt-8 flex flex-col gap-4"
      >
        <ProfileRoles
          roles={allRoles}
          value={selected}
          onChange={setSelected}
          disabled={busy}
        />

        {mine.length > 0 ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Aktualna rola główna:{" "}
            {mine
              .filter((r) => r.isPrimary)
              .map((r) => r.name)
              .join(", ") || "brak"}
          </p>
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

        <Button
          type="submit"
          size="lg"
          disabled={busy || !selected}
          className="w-full sm:w-auto"
        >
          {busy ? "Zapisywanie…" : "Zapisz rolę"}
        </Button>
      </form>
    </main>
  );
}
