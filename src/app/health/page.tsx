// /health — shows whether the app is running and whether it can reach the database.
// Open it after `npm run dev` to check your setup. No login, no school data.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { EnvError, getEnv } from "@/config/env";
import { checkDatabase } from "@/db/health";
import styles from "./health.module.css";

export const metadata: Metadata = { title: "Health · Edupilot" };

export default function HealthPage() {
  return (
    <main className={styles.page}>
      <h1 className="h1">System health</h1>
      <div className={styles.card}>
        <div className={styles.row}>
          <span>App</span>
          <StatusChip tone="success">Running</StatusChip>
        </div>
        <Suspense fallback={<DatabaseRow state="checking" />}>
          <DatabaseStatus />
        </Suspense>
      </div>
    </main>
  );
}

async function DatabaseStatus() {
  // Wait for a real request so the check runs every time, never at build time.
  await connection();

  try {
    getEnv();
  } catch (error) {
    if (error instanceof EnvError) return <DatabaseRow state="down" detail={error.message} />;
    throw error;
  }

  const result = await checkDatabase();
  return result.ok ? (
    <DatabaseRow state="up" detail={`Answered in ${result.latencyMs} ms`} />
  ) : (
    <DatabaseRow state="down" detail={result.error} />
  );
}

function DatabaseRow({ state, detail }: { state: "checking" | "up" | "down"; detail?: string }) {
  return (
    <>
      <div className={styles.row}>
        <span>Database</span>
        {state === "checking" && <StatusChip tone="neutral">Checking…</StatusChip>}
        {state === "up" && <StatusChip tone="success">Connected</StatusChip>}
        {state === "down" && <StatusChip tone="danger">Not reachable</StatusChip>}
      </div>
      {state === "up" && <p className={styles.detail}>{detail}</p>}
      {state === "down" && (
        <AlertBanner tone="danger" title="The app cannot reach the database">
          {detail}
        </AlertBanner>
      )}
    </>
  );
}
