"use client";

import Link from "next/link";
import { CompanyPanel } from "./CompanyPanel";
import { EventLog } from "./EventLog";
import { StaffBoard } from "./StaffBoard";
import { formatWhen } from "./format";
import { useShopBoard } from "./useShopBoard";
import styles from "./ops.module.css";

export function OpsScreen() {
  const board = useShopBoard();
  const { snapshot } = board;

  return (
    <main className={styles.page} aria-busy={snapshot === null}>
      <h1>Ops</h1>
      <p>Choose a driver, then work the open orders.</p>
      <p className={styles.nav}>
        <Link href="/">Customer page</Link>
      </p>
      <BoardNotices board={board} />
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
        <p>Loading the shop...</p>
      )}
    </main>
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
