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

// With 100 schools one after another, a busy run (absence messages, result-day notices,
// invitation batches) could outlast the 5 minutes before the next one. So schools run 4 at a
// time (the connection pool has 5; one stays free for pages on the same server), and no new
// school starts once the run has used TICK_BUDGET_MS. Schools not reached wait for the next
// run: every step is safe to repeat. The starting school moves round each run, so the same
// schools are never always last.
export const TICK_SCHOOLS_AT_ONCE = 4;
export const TICK_BUDGET_MS = 4 * 60 * 1000;
const TICK_EVERY_MS = 5 * 60 * 1000;

type TickTotal = DeliveryResult & { schools: number; queued: number; errors: number; invitationsSent: number; schoolsLeft: number };

export async function runTick(now: Date = new Date(), db: Db = getDb(), options: { budgetMs?: number; atOnce?: number } = {}) {
  const budgetMs = options.budgetMs ?? TICK_BUDGET_MS;
  const atOnce = options.atOnce ?? TICK_SCHOOLS_AT_ONCE;
  const started = Date.now();
  // CROSS-SCHOOL ACCESS: the only list of every school, so each one's work can run. Everything
  // after this runs inside withSchool for that one school.
  const all = await db.select({ id: schools.id }).from(schools).orderBy(schools.id);
  const first = all.length ? Math.floor(now.getTime() / TICK_EVERY_MS) % all.length : 0;
  const order = [...all.slice(first), ...all.slice(0, first)];
  const total: TickTotal = { schools: all.length, queued: 0, sent: 0, retrying: 0, failed: 0, skipped: 0, errors: 0, invitationsSent: 0, schoolsLeft: 0 };

  let next = 0;
  async function worker() {
    while (next < order.length) {
      if (Date.now() - started >= budgetMs) return;
      const { id } = order[next++];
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
  }
  await Promise.all(Array.from({ length: Math.min(atOnce, order.length) }, worker));
  total.schoolsLeft = order.length - next;
  if (total.schoolsLeft > 0) {
    await recordErrorQuietly({ place: "job tick", message: `${total.schoolsLeft} of ${all.length} schools waited for the next run (time budget used)` });
  }
  return total;
}
