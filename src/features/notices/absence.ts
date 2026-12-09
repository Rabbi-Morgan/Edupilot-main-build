// The absence message (plan S10: "absence message by 11 AM in a caring tone, none for normal
// attendance"). Rule (owner's choice, brief section 12): on a school day, at the school's send
// time (Delivery settings, 10:30 by default), every active pupil with no gate scan-in and not
// ticked present for the morning gets one message to the guardian the school contacts first.
// Staff can also send them earlier with "Send absence notices" on the absentee list.
// Edit the wording in absenceText().
import { and, eq, inArray, like } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { attendanceMarks, messages, schools, type MessageStatus } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { timeAt, type SchoolClock } from "@/features/attendance/clock";
import { readSettings, schoolNow } from "@/features/attendance/settings";
import { openDaysIn } from "@/features/calendar/open-days";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";
import { openChannels, readProvider } from "./channels";
import { deliverDue, enqueue, typeIsOn } from "./queue";
import { activePupilsIn, firstNameOf, messagesFor, primaryContacts } from "./recipients";

export function absenceText(input: { parent: string; child: string; day: string; school: string }) {
  const child = firstNameOf(input.child);
  return {
    subject: `${child} is not at school today`,
    body: [
      `Dear ${input.parent},`,
      `${input.child} has not arrived at ${input.school} today, ${formatDay(input.day)}. We hope all is well.`,
      `If ${child} is unwell or away today, please let the school office know. If ${child} is on the way, there is nothing you need to do.`,
      `With warm wishes,\n${input.school}`,
    ].join("\n\n"),
    short: `${input.school}: ${child} has not arrived at school today. We hope all is well. Please let the office know if ${child} is away.`,
  };
}

// Due once the send time has passed, until the school day ends (a message after home time
// would only worry a parent).
export function absenceDue(clock: SchoolClock, sendAt: string, dayEndsAt: string): boolean {
  return clock.time >= sendAt && clock.time < dayEndsAt;
}

// Pupils with no morning mark today: never scanned in, never ticked present.
async function notArrived(tx: TenantTx, day: string) {
  const kids = await activePupilsIn(tx);
  const marks = await tx.select({ pupilId: attendanceMarks.pupilId, morning: attendanceMarks.morning }).from(attendanceMarks).where(eq(attendanceMarks.day, day));
  const here = new Set(marks.filter((m) => m.morning).map((m) => m.pupilId));
  return kids.filter((k) => !here.has(k.id));
}

// Queues today's absence messages. Safe to call many times: each pupil's message for the day is
// queued once (dedupe key). Returns how many were added.
export async function queueAbsenceMessages(tx: TenantTx, schoolId: string, day: string, createdBy: string | null): Promise<number> {
  if (!(await typeIsOn(tx, "absence"))) return 0;
  if ((await openDaysIn(tx, day, day)).length === 0) return 0;
  const channels = openChannels(await readProvider(tx));
  const [school] = await tx.select({ name: schools.name }).from(schools);
  const kids = await notArrived(tx, day);
  const contacts = await primaryContacts(tx, kids.map((k) => k.familyId));
  const rows = kids.flatMap((k) => {
    const contact = contacts.get(k.familyId);
    if (!contact) return [];
    const text = absenceText({ parent: contact.name, child: `${k.firstName} ${k.lastName}`, day, school: school?.name ?? "" });
    return messagesFor(contact, channels, text, { type: "absence", pupilId: k.id, createdBy, dedupe: `absence:${k.id}:${day}` });
  });
  return enqueue(tx, schoolId, rows);
}

// "Send absence notices" (Figma A06.8). Same rule as the automatic run, sent now.
export async function sendAbsenceNotices(actor: Actor, now: Date = new Date(), db: Db = getDb()): Promise<number> {
  assertCan(actor, "attendance.view");
  const queued = await withSchool(
    actor.schoolId,
    async (tx) => {
      const { clock } = await schoolNow(tx, now);
      if (!(await typeIsOn(tx, "absence"))) throw new InputError("Absence messages are switched off in School setup → Notifications.");
      if ((await openDaysIn(tx, clock.day, clock.day)).length === 0) throw new InputError("Today is not a school day.");
      const added = await queueAbsenceMessages(tx, actor.schoolId, clock.day, actor.userId);
      if (added > 0) {
        await auditAs(tx, actor, {
          action: "absence_notices.sent",
          summary: `Sent absence messages for ${formatDay(clock.day)} (${added})`,
          // Not "notification": that type is the settings page's "Last changed" line.
          recordType: "absence_notices",
          recordLabel: "Absence messages",
          newValue: { day: clock.day, messages: added },
        });
      }
      return added;
    },
    db,
  );
  await deliverDue(actor.schoolId, now, db);
  return queued;
}

// time: when it was sent, in the school's time zone ("10:31"), or empty.
export type AbsenceStatus = { status: MessageStatus; retrying: boolean; time: string; channel: string };

// The best message status per pupil for a day, for the absentee list (sent beats waiting beats
// failed). Pupils with no row: not sent (yet).
export async function absenceStatuses(actor: Actor, day: string, pupilIds: string[], db: Db = getDb()) {
  assertCan(actor, "attendance.view");
  return withSchool(actor.schoolId, (tx) => absenceStatusesIn(tx, day, pupilIds), db);
}

// The same inside a transaction whose caller already checked who may see it (S13: a class
// teacher's home shows the messages for their own class only).
export async function absenceStatusesIn(tx: TenantTx, day: string, pupilIds: string[]) {
  const on = await typeIsOn(tx, "absence");
  const { timeZone } = await readSettings(tx);
  const out = new Map<string, AbsenceStatus>();
  if (pupilIds.length === 0) return { on, statuses: out };
  const rows = await tx
    .select({ pupilId: messages.pupilId, status: messages.status, attempts: messages.attempts, sentAt: messages.sentAt, channel: messages.channel })
    .from(messages)
    .where(and(eq(messages.type, "absence"), inArray(messages.pupilId, pupilIds), like(messages.dedupeKey, `absence:%:${day}:%`)));
  const rank: Record<MessageStatus, number> = { sent: 5, sending: 4, queued: 3, failed: 2, skipped: 1 };
  for (const r of rows) {
    if (!r.pupilId) continue;
    const current = out.get(r.pupilId);
    if (current && rank[current.status] >= rank[r.status]) continue;
    out.set(r.pupilId, { status: r.status, retrying: r.status === "queued" && r.attempts > 0, time: timeAt(r.sentAt, timeZone), channel: r.channel });
  }
  return { on, statuses: out };
}
