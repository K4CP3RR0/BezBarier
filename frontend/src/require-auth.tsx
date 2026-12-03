"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function RequireAuth({
  children,
  next = "/mapa",
}: {
  children: React.ReactNode;
  next?: string;
}) {
  const router = useRouter();
  const { data: session, isPending, isRefetching } = authClient.useSession();

  useEffect(() => {
    if (!isPending && !isRefetching && !session) {
      router.replace(`/logowanie?next=${encodeURIComponent(next)}`);
    }
  }, [isPending, isRefetching, session, router, next]);

  if (isPending || (isRefetching && !session)) {
    return (
      <p
        className="px-6 py-16 text-sm text-muted-foreground"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        Sprawdzam sesję…
      </p>
    );
  }

  if (!session) return null;
  return <>{children}</>;
}
