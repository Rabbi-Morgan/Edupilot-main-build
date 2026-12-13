// Operations (Figma P04 Operations and releases, phone P04.m): how the service is doing.
//
// CENTRAL OPERATIONS DATA: reads app_errors and job_runs (S17, no school_id) on the owner
// connection, and pings the database. No school data. Releases, backups and uptime are not
// recorded by the app (they live in the host and GitHub Actions), so those parts of P04 are
// not built: docs/DESIGN-GAPS.md.
import { and, count, desc, gt, max, sql } from "drizzle-orm";
import { getEnv } from "@/config/env";
import { getDb, type Db } from "@/db/client";
import { appErrors } from "@/db/schema";
import { checkDatabase } from "@/db/health";
import { lastJobRun } from "@/features/operations/jobs";
import type { Owner } from "./accounts";

// The tick runs every 5 minutes; three missed runs means the scheduler stopped (as /health/check).
export const TICK_STALE_MINUTES = 15;

export type ServiceState = "ok" | "delayed" | "down" | "off";
export type Service = { name: string; detail: string; state: ServiceState; checkedAt: Date | null };
export type ErrorGroup = { place: string; message: string; times: number; lastAt: Date };

export type Operations = {
  services: Service[];
  errorsDay: number;
  errorsWeek: number;
  // The same error in the same place counts once.
  recentErrors: ErrorGroup[];
};

// Pure, so it can be tested: the message tick's state from when it last finished.
export function tickState(last: Date | null, now: Date, isProduction: boolean): ServiceState {
  // In development the app runs the tick itself and does not note it.
  if (!isProduction) return last ? "ok" : "off";
  if (!last) return "down";
  return now.getTime() - last.getTime() < TICK_STALE_MINUTES * 60_000 ? "ok" : "delayed";
}

export async function getOperations(_owner: Owner, now = new Date(), db: Db = getDb()): Promise<Operations> {
  const env = getEnv();
  const database = await checkDatabase();
  const services: Service[] = [
    {
      name: "Database and app",
      detail: database.ok ? `Answered in ${database.latencyMs} ms` : "No answer from the database",
      state: database.ok ? "ok" : "down",
      checkedAt: now,
    },
  ];
  if (!database.ok) {
    return { services, errorsDay: 0, errorsWeek: 0, recentErrors: [] };
  }

  const lastTick = await lastJobRun("tick", db);
  services.push({
    name: "Message tick",
    detail: env.IS_PRODUCTION ? "Sends emails, SMS and reminders every 5 minutes" : "Runs inside the app in development",
    state: tickState(lastTick, now, env.IS_PRODUCTION),
    checkedAt: lastTick,
  });
  services.push({
    name: "Email delivery",
    detail: env.RESEND_API_KEY ? "Sent through Resend" : "Not set up: emails go to the dev inbox",
    state: env.RESEND_API_KEY ? "ok" : "off",
    checkedAt: null,
  });

  const day = new Date(now.getTime() - 24 * 60 * 60_000);
  const week = new Date(now.getTime() - 7 * 24 * 60 * 60_000);
  // CENTRAL OPERATIONS DATA: error counts.
  const [counts] = await db
    .select({
      day: sql<number>`count(*) filter (where ${appErrors.happenedAt} > ${day.toISOString()}::timestamptz)::int`,
      week: count(),
    })
    .from(appErrors)
    .where(gt(appErrors.happenedAt, week));
  // CENTRAL OPERATIONS DATA: the last week's errors, one row per kind.
  const groups = await db
    .select({
      place: appErrors.place,
      message: sql<string>`min(${appErrors.message})`,
      times: count(),
      lastAt: max(appErrors.happenedAt),
    })
    .from(appErrors)
    .where(and(gt(appErrors.happenedAt, week)))
    .groupBy(appErrors.fingerprint, appErrors.place)
    .orderBy(desc(max(appErrors.happenedAt)))
    .limit(10);

  return {
    services,
    errorsDay: Number(counts?.day ?? 0),
    errorsWeek: Number(counts?.week ?? 0),
    recentErrors: groups.map((g) => ({ place: g.place, message: g.message, times: Number(g.times), lastAt: g.lastAt ?? now })),
  };
}
