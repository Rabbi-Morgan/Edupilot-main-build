// Server error alerts (S17, owner's choice: no outside service). Every server error is
// recorded in app_errors; the owner (ALERT_EMAIL) gets one email for the first error of each
// kind in a quiet spell of ALERT_QUIET_MINUTES, not one per request.
//
// CENTRAL OPERATIONS DATA: app_errors has no school_id; read on the owner connection.
// Messages are cut to 500 characters. Never put pupil data in an error message.
import { createHash } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { getEnv } from "@/config/env";
import { getDb, type Db } from "@/db/client";
import { appErrors } from "@/db/schema";
import { sendEmail } from "@/features/email/send";

export const ALERT_QUIET_MINUTES = 30;

export type ErrorReport = { place: string; message: string; digest?: string | null };

// Ids and numbers in paths would make every pupil's page a different "kind" of error.
export function placeOf(path: string): string {
  return path
    .split("?")[0]
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id")
    .replace(/\/\d+(?=\/|$)/g, "/:n")
    .slice(0, 200);
}

export function fingerprintOf(report: ErrorReport): string {
  const firstLine = report.message.split("\n")[0].slice(0, 200);
  return createHash("sha256").update(`${report.place}|${firstLine}`).digest("hex").slice(0, 32);
}

export async function recordError(report: ErrorReport, db: Db = getDb()): Promise<{ alerted: boolean }> {
  const fingerprint = fingerprintOf(report);
  const since = new Date(Date.now() - ALERT_QUIET_MINUTES * 60_000);
  const [recent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(appErrors)
    .where(and(eq(appErrors.fingerprint, fingerprint), eq(appErrors.alerted, 1), gt(appErrors.happenedAt, since)));
  const to = getEnv().ALERT_EMAIL;
  const alert = Boolean(to) && recent.n === 0;
  await db.insert(appErrors).values({
    fingerprint,
    place: report.place.slice(0, 200),
    message: report.message.slice(0, 500),
    digest: report.digest ?? null,
    alerted: alert ? 1 : 0,
  });
  if (alert && to) {
    const text = [
      `Edupilot had a server error.`,
      ``,
      `Where: ${report.place}`,
      `Error: ${report.message.slice(0, 500)}`,
      report.digest ? `Digest: ${report.digest} (search the server log for it)` : ``,
      ``,
      `More of the same error in the next ${ALERT_QUIET_MINUTES} minutes are recorded but not emailed.`,
      `See every error: select * from app_errors order by happened_at desc;`,
    ].join("\n");
    await sendEmail({ to, subject: `Edupilot error: ${report.place}`, text, html: `<pre>${escapeHtml(text)}</pre>` });
  }
  return { alerted: alert };
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

// Never let the alert itself break the request or job that failed.
export async function recordErrorQuietly(report: ErrorReport): Promise<void> {
  try {
    await recordError(report);
  } catch (error) {
    console.error("[edupilot] could not record an error", error);
  }
}
