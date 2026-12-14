"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, CircleAlert, CircleCheck, Flag, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { AdminOverview, type OverviewFilter } from "./overview";

const statusNames = {
  REPORTED: "Zgłoszona",
  CONFIRMED: "Potwierdzona",
  DISPUTED: "Sporna",
  RESOLVED: "Rozwiązana",
};
type Status = keyof typeof statusNames;
const roleNames = { VOLUNTEER: "Wolontariusz", ADMIN: "Administrator" };
type ManagedRole = keyof typeof roleNames;
type Barrier = {
  id: string;
  category: string;
  description: string;
  status: Status;
};
type Account = {
  id: string;
  name: string;
  email: string;
  blocked: boolean;
  reason: string | null;
  roles: ManagedRole[];
};
type Result = { rows: Barrier[] | Account[]; hasMore: boolean };
type Notice = { id: number; time: string; text: string; error: boolean };
const overviewStatuses = {
  reported: "REPORTED",
  disputed: "DISPUTED",
  resolved: "RESOLVED",
};
const field =
  "min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm";

export function AdminPanel() {
  const [view, setView] = useState<"barriers" | "accounts">("barriers");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [blockedOnly, setBlockedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>();
  const [activity, setActivity] = useState<Notice[]>([]);
  const noticeSequence = useRef(0);
  const [response, setResponse] = useState<{
    key: string;
    result?: Result;
    error?: string;
  }>();
  const params = new URLSearchParams({
    page: String(page),
    ...(view === "accounts"
      ? { q: query, blocked: String(blockedOnly) }
      : { status }),
  });
  const path = "/admin/" + view + "?" + params.toString();
  const key = path + ":" + revision;
  const data = response?.key === key ? response : undefined;

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<Result>(path, { signal: controller.signal, cache: "no-store" })
      .then((result) => {
        if (!controller.signal.aborted) setResponse({ key, result });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setResponse({
            key,
            error:
              error instanceof Error
                ? error.message
                : "Nie udało się pobrać danych.",
          });
      });
    return () => controller.abort();
  }, [path, key]);

  function notify(text: string, error = false) {
    const entry = {
      id: ++noticeSequence.current,
      time: new Date().toLocaleTimeString("pl-PL", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      text,
      error,
    };
    setNotice(entry);
    setActivity((items) => [entry, ...items].slice(0, 6));
  }

  function filterOverview(filter: OverviewFilter) {
    setPage(1);
    if (filter === "blocked") {
      setView("accounts");
      setQuery("");
      setBlockedOnly(true);
    } else {
      setView("barriers");
      setStatus(overviewStatuses[filter]);
    }
  }

  async function update(
    id: string,
    suffix: string,
    body: unknown,
    confirmation: string,
  ) {
    if (busy) return;
    setBusy(id);
    setNotice(undefined);
    try {
      await apiFetch(
        "/admin/" + view + "/" + encodeURIComponent(id) + "/" + suffix,
        {
          method: "PUT",
          body: JSON.stringify(body),
        },
      );
      notify(confirmation);
      setRevision((value) => value + 1);
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Nie udało się zapisać zmiany.",
        true,
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-5" aria-label="Moderacja">
      <AdminOverview
        revision={revision}
        activeFilter={
          view === "accounts"
            ? blockedOnly
              ? "blocked"
              : undefined
            : (
                Object.keys(
                  overviewStatuses,
                ) as (keyof typeof overviewStatuses)[]
              ).find((key) => overviewStatuses[key] === status)
        }
        onFilter={filterOverview}
        disabled={busy !== null}
      />
      <details className="rounded-2xl border border-border bg-card px-4 py-3">
        <summary className="cursor-pointer rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          <Bell aria-hidden className="mr-2 inline size-4" />
          Ostatnie akcje w tej sesji{" "}
          {activity.length > 0 && `(${activity.length})`}
        </summary>
        {activity.length ? (
          <ol className="mt-3 divide-y divide-border">
            {activity.map((entry) => (
              <li
                key={entry.id}
                className="flex items-start gap-3 py-2 text-sm"
              >
                <span className="tabular-nums text-muted-foreground">
                  {entry.time}
                </span>
                <span>
                  {entry.error && <strong>Błąd. </strong>}
                  {entry.text}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Tutaj pojawią się wyniki wykonanych akcji.
          </p>
        )}
      </details>
      <div
        className={
          notice
            ? "pointer-events-none fixed inset-x-4 bottom-4 z-50 sm:inset-x-auto sm:right-6 sm:max-w-sm"
            : "sr-only"
        }
      >
        <div
          className={
            notice
              ? "pointer-events-auto flex items-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-xl"
              : undefined
          }
        >
          {notice &&
            (notice.error ? (
              <CircleAlert
                aria-hidden
                className="mt-1 size-5 shrink-0 text-destructive"
              />
            ) : (
              <CircleCheck
                aria-hidden
                className="mt-1 size-5 shrink-0 text-emerald-700 dark:text-emerald-400"
              />
            ))}
          <div className="min-w-0 flex-1 break-words text-sm">
            <p role="status">{notice && !notice.error ? notice.text : ""}</p>
            <p role="alert">{notice?.error ? notice.text : ""}</p>
          </div>
          {notice && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Zamknij powiadomienie"
              onClick={() => setNotice(undefined)}
            >
              <X aria-hidden />
            </Button>
          )}
        </div>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Sekcje panelu">
        <Button
          type="button"
          size="lg"
          variant={view === "barriers" ? "default" : "outline"}
          aria-pressed={view === "barriers"}
          disabled={busy !== null}
          onClick={() => {
            setView("barriers");
            setPage(1);
            setStatus("");
          }}
        >
          <Flag aria-hidden /> Bariery
        </Button>
        <Button
          type="button"
          size="lg"
          variant={view === "accounts" ? "default" : "outline"}
          aria-pressed={view === "accounts"}
          disabled={busy !== null}
          onClick={() => {
            setView("accounts");
            setPage(1);
            setBlockedOnly(false);
          }}
        >
          <Users aria-hidden /> Konta
        </Button>
      </nav>
      <h2 className="font-heading text-xl font-semibold">
        {view === "barriers" ? "Moderacja barier" : "Zarządzanie kontami"}
      </h2>
      {view === "barriers" ? (
        <label className="grid max-w-sm gap-1 text-sm">
          Filtruj według statusu
          <select
            className={field}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Wszystkie statusy</option>
            {Object.entries(statusNames).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <form
          className="flex max-w-lg flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(
              String(new FormData(event.currentTarget).get("q") ?? "").trim(),
            );
            setPage(1);
          }}
        >
          <label className="grid flex-1 gap-1 text-sm">
            Imię lub adres e-mail
            <input
              key={query}
              name="q"
              className={field}
              maxLength={100}
              defaultValue={query}
            />
          </label>
          <Button type="submit" size="lg">
            Szukaj
          </Button>
        </form>
      )}
      {view === "accounts" && blockedOnly && (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setBlockedOnly(false);
            setPage(1);
          }}
        >
          Zablokowane konta · wyczyść filtr
        </Button>
      )}
      {!data && (
        <p role="status" className="text-sm">
          Ładowanie…
        </p>
      )}
      {data?.error && (
        <p role="alert" className="text-sm text-destructive">
          {data.error}
        </p>
      )}
      {data?.error && (
        <Button
          variant="outline"
          type="button"
          onClick={() => setRevision((value) => value + 1)}
        >
          Ponów
        </Button>
      )}
      {data?.result?.rows.length === 0 && <p role="status">Brak wyników.</p>}
      {data?.result && (
        <ul className="grid gap-3">
          {data.result.rows.map((row) => (
            <li
              className="rounded-xl border border-border bg-card p-4 sm:p-5"
              key={row.id}
            >
              {"email" in row ? (
                <AccountActions
                  account={row}
                  busy={busy !== null}
                  onRole={(role, enabled) =>
                    void update(
                      row.id,
                      "roles/" + role,
                      { enabled },
                      `${row.name} · ${enabled ? "nadano rolę" : "odebrano rolę"}: ${roleNames[role]}.`,
                    )
                  }
                  onBlock={(blocked, reason) =>
                    void update(
                      row.id,
                      "block",
                      { blocked, reason },
                      `${row.name} · ${blocked ? "konto zablokowane" : "konto odblokowane"}.`,
                    )
                  }
                />
              ) : (
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{row.category}</h3>
                    <p className="mt-1 break-words text-sm text-muted-foreground">
                      {row.description}
                    </p>
                  </div>
                  <form
                    className="flex flex-wrap items-end gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const next = new FormData(event.currentTarget).get(
                        "status",
                      );
                      if (
                        typeof next === "string" &&
                        Object.hasOwn(statusNames, next) &&
                        next !== row.status
                      )
                        void update(
                          row.id,
                          "status",
                          { status: next },
                          `${row.category} · zmieniono status na „${statusNames[next as Status]}”.`,
                        );
                    }}
                  >
                    <label className="grid gap-1 text-sm">
                      Status
                      <select
                        key={row.status}
                        name="status"
                        defaultValue={row.status}
                        className={field}
                        disabled={busy !== null}
                      >
                        {Object.entries(statusNames).map(([code, label]) => (
                          <option key={code} value={code}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Button type="submit" size="lg" disabled={busy !== null}>
                      Zapisz status
                    </Button>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || data?.result?.hasMore) && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={page === 1 || busy !== null}
            onClick={() => setPage(page - 1)}
          >
            Poprzednia
          </Button>
          <span className="text-sm">Strona {page}</span>
          <Button
            type="button"
            variant="outline"
            disabled={!data?.result?.hasMore || busy !== null}
            onClick={() => setPage(page + 1)}
          >
            Następna
          </Button>
        </div>
      )}
    </section>
  );
}

function AccountActions({
  account,
  busy,
  onRole,
  onBlock,
}: {
  account: Account;
  busy: boolean;
  onRole: (role: ManagedRole, enabled: boolean) => void;
  onBlock: (blocked: boolean, reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-3">
      <div>
        <h3 className="break-all font-semibold">{account.name}</h3>
        <p className="break-all text-sm text-muted-foreground">
          {account.email}
        </p>
        <p className="mt-1 text-sm">
          {account.blocked ? "Konto zablokowane" : "Konto aktywne"}
          {account.reason ? " · " + account.reason : ""}
        </p>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Role konta">
        {(Object.keys(roleNames) as ManagedRole[]).map((role) => (
          <Button
            type="button"
            size="lg"
            key={role}
            variant="outline"
            disabled={busy}
            onClick={() => onRole(role, !account.roles.includes(role))}
          >
            {account.roles.includes(role) ? "Zdejmij: " : "Nadaj: "}
            {roleNames[role]}
          </Button>
        ))}
      </div>
      {account.blocked ? (
        <Button
          type="button"
          size="lg"
          variant="outline"
          disabled={busy}
          onClick={() => onBlock(false, "")}
        >
          Odblokuj konto
        </Button>
      ) : (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onBlock(true, reason);
          }}
        >
          <label className="grid gap-1 text-sm">
            Powód blokady (opcjonalnie)
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className={field}
              maxLength={300}
              disabled={busy}
            />
          </label>
          <Button type="submit" size="lg" variant="destructive" disabled={busy}>
            Zablokuj konto
          </Button>
        </form>
      )}
    </div>
  );
}
