// S24 backups and restore drills (Figma P04 "Last backup", "Backups and drills"). The backup
// workflow (.github/workflows/backup.yml) reports every run, good or failed, to
// POST /jobs/backup-report. A failed run, or no good backup for BACKUP_STALE_HOURS, raises an
// alert (once).
//
// CENTRAL OPERATIONS DATA: platform_backup_runs, on the owner connection. No school data.
import { and, desc, eq, gt } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { platformBackupRuns } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { sendAlertOnce } from "./alerts";

// Hourly backups run in the school day and one every night: a day without one is a problem.
export const BACKUP_STALE_HOURS = 26;
export const BACKUP_KINDS = ["hourly", "nightly", "drill"] as const;
export type BackupKind = (typeof BACKUP_KINDS)[number];

export async function recordBackupRun(report: { kind: string; ok: boolean; detail?: string }, now = new Date(), db: Db = getDb()) {
  if (!BACKUP_KINDS.includes(report.kind as BackupKind)) throw new InputError("kind must be hourly, nightly or drill.");
  const detail = (report.detail ?? "").slice(0, 500);
  const [run] = await db.insert(platformBackupRuns).values({ kind: report.kind, ok: report.ok, detail, finishedAt: now }).returning();
  if (!run.ok) {
    const what = run.kind === "drill" ? "The restore drill" : `The ${run.kind} backup`;
    await sendAlertOnce(
      { kind: "backup", key: `failed:${run.id}`, subject: `${what} failed`, text: `${what} failed at ${now.toISOString()}.\n${detail || "See the backup workflow's log."}` },
      db,
    );
  }
  return run;
}

export async function lastGoodBackup(db: Db = getDb()): Promise<Date | null> {
  const [row] = await db
    .select({ at: platformBackupRuns.finishedAt })
    .from(platformBackupRuns)
    .where(and(eq(platformBackupRuns.ok, true)))
    .orderBy(desc(platformBackupRuns.finishedAt))
    .limit(1);
  return row?.at ?? null;
}

// The tick: no good backup for a day raises one alert per day it stays missing.
export async function checkBackupsStale(now = new Date(), db: Db = getDb()): Promise<boolean> {
  const since = new Date(now.getTime() - BACKUP_STALE_HOURS * 3_600_000);
  const [recent] = await db.select({ id: platformBackupRuns.id }).from(platformBackupRuns).where(and(eq(platformBackupRuns.ok, true), gt(platformBackupRuns.finishedAt, since))).limit(1);
  if (recent) return false;
  // Before the first report ever arrives (a new install), say nothing.
  const [any] = await db.select({ id: platformBackupRuns.id }).from(platformBackupRuns).limit(1);
  if (!any) return false;
  const last = await lastGoodBackup(db);
  return sendAlertOnce(
    {
      kind: "backup",
      key: `stale:${now.toISOString().slice(0, 10)}`,
      subject: `No good backup for ${BACKUP_STALE_HOURS} hours`,
      text: `The last good backup finished ${last ? last.toISOString() : "never"}. Check the backup workflow.`,
    },
    db,
  );
}

export async function listBackupRuns(db: Db = getDb(), limit = 50) {
  return db.select().from(platformBackupRuns).orderBy(desc(platformBackupRuns.finishedAt)).limit(limit);
}
