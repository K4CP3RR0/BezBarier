"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { AdminPanel } from "./panel";
import { getMyRoles } from "@/lib/api";
import { RequireAuth } from "@/require-auth";

export default function AdminPage() {
  return (
    <RequireAuth next="/admin">
      <AdminAccess />
    </RequireAuth>
  );
}

function AdminAccess() {
  const [access, setAccess] = useState<
    "loading" | "allowed" | "denied" | "error"
  >("loading");
  useEffect(() => {
    let active = true;
    getMyRoles()
      .then((roles) => {
        if (active)
          setAccess(
            roles.some((role) => role.code === "ADMIN") ? "allowed" : "denied",
          );
      })
      .catch(() => {
        if (active) setAccess("error");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
      <Link href="/mapa" className="text-sm underline underline-offset-4">
        Wróć do mapy
      </Link>
      <header className="my-7 flex items-start gap-4 rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 px-5 py-8 text-white shadow-lg sm:items-center sm:px-9 sm:py-10">
        <span className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/25">
          <ShieldCheck aria-hidden className="size-6" />
        </span>
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-4xl">
            Panel administracyjny
          </h1>
          <p className="mt-2 text-sm text-emerald-50 sm:text-base">
            Przegląd zgłoszeń, moderacja barier i dostęp do kont.
          </p>
        </div>
      </header>
      {access === "loading" && <p role="status">Sprawdzam dostęp…</p>}
      {access === "denied" && (
        <p role="alert">Dostęp do panelu wymaga roli administratora.</p>
      )}
      {access === "error" && (
        <p role="alert">Nie udało się potwierdzić dostępu. Odśwież stronę.</p>
      )}
      {access === "allowed" && <AdminPanel />}
    </main>
  );
}
