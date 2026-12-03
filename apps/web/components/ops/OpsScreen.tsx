"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { Store } from "lucide-react";
import { CompanyPanel } from "./CompanyPanel";
import { EventLog } from "./EventLog";
import { StaffBoard } from "./StaffBoard";
import { formatWhen } from "./format";
import { useShopBoard } from "./useShopBoard";
import styles from "./ops.module.css";

export function OpsScreen() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const board = useShopBoard(authed === true);
  const { snapshot } = board;

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/ops/session", { cache: "no-store" })
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null);
        const ok = Boolean(body && typeof body === "object" && "ok" in body && body.ok === true);
        if (!cancelled) setAuthed(ok);
      })
      .catch(() => {
        if (!cancelled) setAuthed(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (board.unauthorized) setAuthed(false);
  }, [board.unauthorized]);

  if (authed !== true) {
    return (
      <main className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.pageTitle}>Ops</h1>
        </header>
        {authed === null ? <p className={styles.emptyState}>Checking access.</p> : <OpsLogin onSuccess={() => setAuthed(true)} />}
      </main>
    );
  }

  return (
    <main className={styles.page} aria-busy={snapshot === null}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.pageTitle}>Ops</h1>
          <p className={styles.lede}>Choose a driver, then work the open orders.</p>
        </div>
        <p className={styles.nav}>
          <Link href="/">
            <Store aria-hidden="true" size={18} />
            Customer page
          </Link>
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => {
              void fetch("/api/ops/session", {
                method: "DELETE",
                headers: { "X-Ops-Request": "1" },
              }).finally(() => setAuthed(false));
            }}
          >
            Sign out
          </button>
        </p>
      </header>
      <div className={styles.notices}>
        <BoardNotices board={board} />
      </div>
      {snapshot ? (
        <>
          <StaffBoard
            orders={snapshot.orders}
            drivers={snapshot.drivers}
            events={snapshot.events}
            schedule={board.schedule}
            selectedDriver={board.selectedDriver}
            busyKey={board.busyKey}
            holds={board.holds}
            changedAt={board.changedAt}
            onSelect={board.setSelectedDriver}
            onEvent={(order, event) => void board.sendEvent(order, event)}
            onRetry={(order) => void board.sendRetry(order)}
          />
          <CompanyPanel
            drivers={snapshot.drivers}
            schedule={board.schedule}
            busyKey={board.busyKey}
            onSaveSchedule={board.sendSchedule}
          />
          <EventLog events={snapshot.events} />
        </>
      ) : board.loadError ? null : (
        <p className={styles.emptyState}>Loading the shop...</p>
      )}
    </main>
  );
}

function OpsLogin({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || password.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/ops/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Ops-Request": "1",
        },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const message =
          body && typeof body === "object" && "error" in body && typeof body.error === "string"
            ? body.error
            : "Could not sign in.";
        setError(message);
        return;
      }
      setPassword("");
      onSuccess();
    } catch {
      setError("Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.login} onSubmit={submit}>
      <p>Enter the company password to see orders and drivers.</p>
      <label htmlFor="ops-password">Password</label>
      <input
        id="ops-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy || password.length === 0}>
        {busy ? "Checking..." : "Sign in"}
      </button>
    </form>
  );
}

export function BoardNotices({
  board,
}: {
  board: Pick<
    ReturnType<typeof useShopBoard>,
    "loadedAt" | "actionError" | "scheduleError" | "loadError"
  >;
}) {
  return (
    <>
      {board.loadedAt ? <p className={styles.meta}>Last snapshot {formatWhen(board.loadedAt)}</p> : null}
      {board.actionError ? (
        <p className={styles.error} role="alert">
          {board.actionError}
        </p>
      ) : null}
      {board.scheduleError ? (
        <p className={styles.error} role="alert">
          {board.scheduleError}
        </p>
      ) : null}
      {board.loadError ? (
        <p className={styles.error} role="alert">
          {board.loadError}
        </p>
      ) : null}
    </>
  );
}
