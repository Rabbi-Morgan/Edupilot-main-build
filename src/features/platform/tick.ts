// S24 platform jobs on the regular tick (/jobs/tick): the 60-day licence renewal reminders,
// hosting bill and card reminders, the missing-backup check, and (S25) school data exports. Each sends at most once
// (platform_alerts, licence.renewal_reminder_for), so running every 5 minutes is safe.
import { getDb, type Db } from "@/db/client";
import { recordErrorQuietly } from "@/features/operations/errors";
import { checkBackupsStale } from "./backups";
import { clearExpiredExports, prepareNextExport } from "./exports";
import { sendHostingReminders } from "./hosting";
import { sendRenewalReminders } from "./licences";

export async function runPlatformTick(now = new Date(), db: Db = getDb()) {
  const result = { renewalReminders: 0, hostingReminders: 0, backupAlert: false, exportMade: null as string | null, exportsCleared: 0 };
  // One job's problem must not stop the others.
  const attempt = async (place: string, work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      await recordErrorQuietly({ place: `job platform ${place}`, message: error instanceof Error ? error.message : String(error) });
    }
  };
  await attempt("renewals", async () => {
    result.renewalReminders = await sendRenewalReminders(now, db);
  });
  await attempt("hosting", async () => {
    result.hostingReminders = await sendHostingReminders(now, db);
  });
  await attempt("backups", async () => {
    result.backupAlert = await checkBackupsStale(now, db);
  });
  await attempt("exports", async () => {
    result.exportsCleared = await clearExpiredExports(now, db);
    result.exportMade = await prepareNextExport(now, db);
  });
  return result;
}
