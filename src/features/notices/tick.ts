// The regular run that makes timed messages happen (owner's choice: a URL a scheduler calls
// every 5 minutes, no Redis). For each school: queue today's absence messages once the send time
// has passed, queue calendar reminders, then send everything due (including retries), then a
// batch of queued account invitations.
// Every step is safe to repeat: dedupe keys stop a message being queued twice.
// Called by /jobs/tick (src/app/jobs/tick/route.ts) and, in development, by dev-ticker.ts.
import { getDb, type Db } from "@/db/client";
import { schoolProfiles, schools } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { schoolNow } from "@/features/attendance/settings";
import { recordErrorQuietly } from "@/features/operations/errors";
import { sendQueuedInvitations } from "@/features/users/service";
import { absenceDue, queueAbsenceMessages } from "./absence";
import { deliverDue, type DeliveryResult } from "./queue";
import { queueCalendarReminders } from "./reminders";
import type { Sender } from "./send";

export async function runSchoolTick(schoolId: string, now: Date = new Date(), db: Db = getDb(), send?: Sender) {
  const queued = await withSchool(
    schoolId,
    async (tx) => {
      const { settings, clock } = await schoolNow(tx, now);
      const [profile] = await tx.select({ absenceSendAt: schoolProfiles.absenceSendAt }).from(schoolProfiles);
      let added = 0;
      if (absenceDue(clock, profile?.absenceSendAt ?? "10:30", settings.dayEndsAt)) {
        added += await queueAbsenceMessages(tx, schoolId, clock.day, null);
      }
      added += await queueCalendarReminders(tx, schoolId, clock);
      return added;
    },
    db,
  );
  const delivered = await deliverDue(schoolId, now, db, send);
  // "Invite everyone waiting" queues invitations; a batch goes out on each run.
  const invitations = await sendQueuedInvitations(schoolId, now, db);
  return { queued, ...delivered, invitationsSent: invitations.sent };
}

export async function runTick(now: Date = new Date(), db: Db = getDb()) {
  // CROSS-SCHOOL ACCESS: the only list of every school, so each one's work can run. Everything
  // after this runs inside withSchool for that one school.
  const all = await db.select({ id: schools.id }).from(schools);
  const total: DeliveryResult & { schools: number; queued: number; errors: number; invitationsSent: number } = { schools: all.length, queued: 0, sent: 0, retrying: 0, failed: 0, skipped: 0, errors: 0, invitationsSent: 0 };
  for (const { id } of all) {
    try {
      const r = await runSchoolTick(id, now, db);
      total.queued += r.queued;
      total.sent += r.sent;
      total.retrying += r.retrying;
      total.failed += r.failed;
      total.skipped += r.skipped;
      total.invitationsSent += r.invitationsSent;
    } catch (error) {
      // One school's problem must not stop the others' messages.
      total.errors += 1;
      console.error(`Message run failed for school ${id}:`, error);
      // S17: the owner hears about it (the school id, never pupil data).
      await recordErrorQuietly({ place: `job tick school ${id}`, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return total;
}
