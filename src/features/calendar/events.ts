// Calendar events (Figma A13): who sees what, add / edit / delete, and approval.
//
// Visibility (owner's choice, S5):
// - "See staff calendar" (every staff group): every event, pending ones tagged Pending.
// - Everyone else (parents): only approved events meant for parents, for every level or for
//   a level one of their children is in. A parent's children are found by the guardian
//   email matching their sign-in email, until the S11 parent portal links them properly.
//
// Approval: "Manage calendar" adds and edits; "Approve calendar events" approves. An
// approver's own saves are approved straight away; anyone else's go to the Approval queue,
// and an edit by them puts an approved event back to pending.
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { calendarEvents, classArms, classes, guardians, pupils, type CalendarEvent } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, can, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { cleanEvent, type CleanEvent, type EventInput } from "./input";

export type EventRow = CalendarEvent;

// Levels of the children whose guardian email is this person's email (not withdrawn).
async function parentLevels(tx: TenantTx, email: string): Promise<string[]> {
  if (!email) return [];
  const rows = await tx
    .selectDistinct({ level: classes.level })
    .from(guardians)
    .innerJoin(pupils, eq(pupils.familyId, guardians.familyId))
    .innerJoin(classArms, eq(classArms.id, pupils.classArmId))
    .innerJoin(classes, eq(classes.id, classArms.classId))
    .where(and(sql`lower(${guardians.email}) = ${email.toLowerCase()}`, eq(pupils.status, "active")));
  return rows.map((r) => r.level);
}

// Events touching the days from..to (YYYY-MM-DD), earliest first, as this person may see them.
export async function listEvents(actor: Actor, range: { from: string; to: string }, db: Db = getDb()): Promise<EventRow[]> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const inRange = and(lte(calendarEvents.startsOn, range.to), gte(calendarEvents.endsOn, range.from));
      if (can(actor, "calendar.staff")) {
        return tx.select().from(calendarEvents).where(inRange).orderBy(asc(calendarEvents.startsOn), asc(calendarEvents.startTime));
      }
      const levels = await parentLevels(tx, actor.email);
      // levels = '{}' (every level) or shares a level with one of the parent's children.
      const forThisFamily = levels.length
        ? sql`(cardinality(${calendarEvents.levels}) = 0 or ${calendarEvents.levels} && string_to_array(${levels.join(",")}, ','))`
        : sql`cardinality(${calendarEvents.levels}) = 0`;
      return tx
        .select()
        .from(calendarEvents)
        .where(and(inRange, eq(calendarEvents.status, "approved"), eq(calendarEvents.forParents, true), forThisFamily))
        .orderBy(asc(calendarEvents.startsOn), asc(calendarEvents.startTime));
    },
    db,
  );
}

// The next few events from today (the "Coming up" card on Figma A13.d2).
export async function comingUp(actor: Actor, today: string, db: Db = getDb()): Promise<EventRow[]> {
  const until = new Date(`${today}T00:00:00Z`);
  until.setUTCDate(until.getUTCDate() + 60);
  const rows = await listEvents(actor, { from: today, to: until.toISOString().slice(0, 10) }, db);
  return rows.slice(0, 6);
}

export async function getEvent(actor: Actor, id: string, db: Db = getDb()): Promise<EventRow | null> {
  assertCan(actor, "calendar.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => (await tx.select().from(calendarEvents).where(eq(calendarEvents.id, id)))[0] ?? null,
    db,
  );
}

export async function listPending(actor: Actor, db: Db = getDb()): Promise<EventRow[]> {
  if (!can(actor, "calendar.approve")) assertCan(actor, "calendar.manage");
  return withSchool(
    actor.schoolId,
    (tx) => tx.select().from(calendarEvents).where(eq(calendarEvents.status, "pending")).orderBy(asc(calendarEvents.startsOn)),
    db,
  );
}

function approvalFields(actor: Actor) {
  return can(actor, "calendar.approve")
    ? { status: "approved" as const, approvedBy: actor.userId, approvedAt: new Date() }
    : { status: "pending" as const, approvedBy: null, approvedAt: null };
}

// Also used by the import, inside its own transaction.
export async function insertEvents(
  tx: TenantTx,
  actor: Actor,
  events: CleanEvent[],
  source: "manual" | "csv" | "ics",
): Promise<{ id: string; status: string }[]> {
  if (events.length === 0) return [];
  return tx
    .insert(calendarEvents)
    .values(events.map((e) => ({ ...e, schoolId: actor.schoolId, source, createdBy: actor.userId, ...approvalFields(actor) })))
    .returning({ id: calendarEvents.id, status: calendarEvents.status });
}

export async function createEvent(actor: Actor, input: EventInput, db: Db = getDb()): Promise<{ id: string; approved: boolean }> {
  assertCan(actor, "calendar.manage");
  const clean = cleanEvent(input);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [created] = await insertEvents(tx, actor, [clean], "manual");
      const approved = created.status === "approved";
      await auditAs(tx, actor, {
        action: "event.created",
        summary: `Added ${clean.title} (${clean.startsOn})${approved ? "" : ", waiting for approval"}`,
        recordType: "calendar_event",
        recordId: created.id,
        recordLabel: clean.title,
        newValue: { ...clean, status: created.status },
      });
      return { id: created.id, approved };
    },
    db,
  );
}

async function findForChange(tx: TenantTx, id: string): Promise<EventRow> {
  const [row] = await tx.select().from(calendarEvents).where(eq(calendarEvents.id, id)).for("update");
  if (!row) throw new InputError("That event no longer exists.");
  return row;
}

const COMPARED: (keyof CleanEvent)[] = ["title", "type", "startsOn", "endsOn", "startTime", "endTime", "place", "notes", "forStaff", "forParents", "levels"];

export async function updateEvent(actor: Actor, id: string, input: EventInput, db: Db = getDb()): Promise<{ approved: boolean }> {
  assertCan(actor, "calendar.manage");
  const clean = cleanEvent(input);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const before = await findForChange(tx, id);
      const oldValue: Record<string, unknown> = {};
      const newValue: Record<string, unknown> = {};
      for (const key of COMPARED) {
        if (JSON.stringify(before[key]) !== JSON.stringify(clean[key])) {
          oldValue[key] = before[key];
          newValue[key] = clean[key];
        }
      }
      if (Object.keys(newValue).length === 0) return { approved: before.status === "approved" };
      const approval = approvalFields(actor);
      if (approval.status !== before.status) {
        oldValue.status = before.status;
        newValue.status = approval.status;
      }
      await tx.update(calendarEvents).set({ ...clean, ...approval, updatedAt: new Date() }).where(eq(calendarEvents.id, id));
      await auditAs(tx, actor, {
        action: "event.updated",
        summary: `Changed ${clean.title}${approval.status === "pending" && before.status === "approved" ? "; it waits for approval again" : ""}`,
        recordType: "calendar_event",
        recordId: id,
        recordLabel: clean.title,
        oldValue,
        newValue,
      });
      return { approved: approval.status === "approved" };
    },
    db,
  );
}

export async function approveEvents(actor: Actor, ids: string[], db: Db = getDb()): Promise<number> {
  assertCan(actor, "calendar.approve");
  if (ids.length === 0) return 0;
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const pending = await tx
        .select()
        .from(calendarEvents)
        .where(and(inArray(calendarEvents.id, ids), eq(calendarEvents.status, "pending")))
        .for("update");
      for (const event of pending) {
        await tx
          .update(calendarEvents)
          .set({ status: "approved", approvedBy: actor.userId, approvedAt: new Date() })
          .where(eq(calendarEvents.id, event.id));
        await auditAs(tx, actor, {
          action: "event.approved",
          summary: `Approved ${event.title} (${event.startsOn}); parents can see it now`,
          recordType: "calendar_event",
          recordId: event.id,
          recordLabel: event.title,
          oldValue: { status: "pending" },
          newValue: { status: "approved" },
        });
      }
      return pending.length;
    },
    db,
  );
}

export async function deleteEvent(actor: Actor, id: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "calendar.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const before = await findForChange(tx, id);
      await tx.delete(calendarEvents).where(eq(calendarEvents.id, id));
      await auditAs(tx, actor, {
        action: "event.deleted",
        summary: `Removed ${before.title} (${before.startsOn})`,
        recordType: "calendar_event",
        recordId: id,
        recordLabel: before.title,
        oldValue: Object.fromEntries(COMPARED.map((key) => [key, before[key]])),
      });
    },
    db,
  );
}
