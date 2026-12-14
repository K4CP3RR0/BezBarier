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
        <p
          className="px-6 py-16 text-sm text-foreground/85"
          role="status"
          aria-busy="true"
        >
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
        setAllRoles(
          roles.filter(
            (role) =>
              role.code !== "VOLUNTEER" ||
              my.some((item) => item.code === role.code),
          ),
        );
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
      <a
        href="#profil-form"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-foreground focus:underline"
      >
        Przejdź do formularza profilu
      </a>
      <div className="flex items-center justify-between gap-4">
        <Link href="/mapa" className="font-heading text-lg font-semibold">
          BezBarier — mapa
        </Link>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11"
          onClick={async () => {
            await authClient.signOut();
            router.replace("/logowanie");
          }}
        >
          Wyloguj
        </Button>
      </div>

      {mine.some((role) => role.code === "ADMIN") && (
        <Link
          href="/admin"
          className="mt-4 self-start underline underline-offset-4"
        >
          Panel administracyjny
        </Link>
      )}
      <h1 className="mt-10 font-heading text-3xl font-semibold tracking-tight">
        Profil
      </h1>
      <p id="profil-lead" className="mt-2 text-sm text-foreground/85">
        Zalogowano jako {session?.user.email}
      </p>

      <form
        id="profil-form"
        onSubmit={onSave}
        aria-busy={busy}
        aria-describedby="profil-lead"
        className="mt-8 flex flex-col gap-4"
      >
        <ProfileRoles
          roles={allRoles}
          value={selected}
          onChange={setSelected}
          disabled={busy}
        />

        {mine.length > 0 ? (
          <p className="text-sm text-foreground/85" aria-live="polite">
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
          <p
            className="text-sm text-foreground/85"
            role="status"
            aria-live="polite"
          >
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
