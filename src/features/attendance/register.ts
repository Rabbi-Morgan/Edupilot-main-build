// The class register (Figma A06.7): a class teacher sees today's gate scans already ticked,
// ticks or unticks each pupil for the morning and the afternoon, and confirms.
// Only the class teacher of that class arm, only today, and only until the register is
// confirmed: by the teacher, or automatically when the school day ends (owner's choice, S6).
// After that, changes are corrections (corrections.ts).
import { and, eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { armClassTeachers, classArms, classes, classRegisters, pupils, staff, users } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { ForbiddenError, assertCan, type Actor } from "@/features/permissions/actor";
import { armDisplayName } from "@/features/setup/arm-label";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";
import { timeAt, type SchoolClock } from "./clock";
import { markState, type MarkState } from "./marks";
import { activePupils, assertOpenDay, marksFor, writeMark } from "./shared";
import { dayHasEnded, isLate, schoolNow, type AttendanceSettings } from "./settings";

export type RegisterStatus = "open" | "confirmed" | "auto";
export type Part = "morning" | "afternoon";

export function isPart(value: string): value is Part {
  return value === "morning" || value === "afternoon";
}

export function registerStatus(
  confirmed: boolean,
  day: string,
  clock: SchoolClock,
  settings: AttendanceSettings,
): RegisterStatus {
  if (confirmed) return "confirmed";
  return dayHasEnded(day, clock, settings) ? "auto" : "open";
}

// The class arms this person is class teacher of (through their staff record).
async function ownArms(tx: TenantTx, userId: string) {
  const rows = await tx
    .select({ id: classArms.id, armName: classArms.name, className: classes.name })
    .from(armClassTeachers)
    .innerJoin(staff, eq(staff.id, armClassTeachers.staffId))
    .innerJoin(classArms, eq(classArms.id, armClassTeachers.classArmId))
    .innerJoin(classes, eq(classes.id, classArms.classId))
    .where(eq(staff.userId, userId))
    .orderBy(classes.name, classArms.name);
  return rows.map((r) => ({ id: r.id, label: armDisplayName(r.className, r.armName) }));
}

export async function myRegisterArms(actor: Actor, db: Db = getDb()) {
  assertCan(actor, "attendance.take");
  return withSchool(actor.schoolId, (tx) => ownArms(tx, actor.userId), db);
}

async function ownArm(tx: TenantTx, actor: Actor, armId: string) {
  const arm = (await ownArms(tx, actor.userId)).find((a) => a.id === armId);
  // Another teacher's class: refused on the server, not only hidden in the menu.
  if (!arm) throw new ForbiddenError("attendance.take, own classes only");
  return arm;
}

export type RegisterRow = { id: string; name: string; scan: string; late: boolean; morning: boolean; afternoon: boolean; state: MarkState };

export async function getRegister(actor: Actor, armId: string, now = new Date(), db: Db = getDb()) {
  assertCan(actor, "attendance.take");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const arm = await ownArm(tx, actor, armId);
      const { settings, clock } = await schoolNow(tx, now);
      await assertOpenDay(tx, clock.day, "Today");
      const kids = await activePupils(tx, and(eq(pupils.classArmId, armId)));
      const marks = await marksFor(tx, clock.day, kids.map((k) => k.id));
      const [confirmed] = await tx
        .select({ at: classRegisters.confirmedAt, by: users.fullName })
        .from(classRegisters)
        .leftJoin(users, eq(users.id, classRegisters.confirmedBy))
        .where(and(eq(classRegisters.classArmId, armId), eq(classRegisters.day, clock.day)));
      const rows: RegisterRow[] = kids.map((k) => {
        const mark = marks.get(k.id);
        const scan = timeAt(mark?.arrivedAt ?? null, settings.timeZone);
        return {
          id: k.id,
          name: k.name,
          scan,
          late: isLate(scan, settings),
          morning: mark?.morning ?? false,
          afternoon: mark?.afternoon ?? false,
          state: markState(mark),
        };
      });
      return {
        arm,
        day: clock.day,
        status: registerStatus(Boolean(confirmed), clock.day, clock, settings),
        confirmedBy: confirmed?.by ?? null,
        confirmedAt: confirmed ? timeAt(confirmed.at, settings.timeZone) : "",
        dayEndsAt: settings.dayEndsAt,
        rows,
      };
    },
    db,
  );
}

type Halves = { morning: boolean; afternoon: boolean };

// What a tick means, the same as at the gate:
//   Morning tab: ticked = here (a newly ticked pupil counts the whole day, like a scan-in; one
//   already marked keeps their afternoon, e.g. after an early scan-out); unticking a pupil who
//   was marked here this morning makes them absent all day.
//   Afternoon tab: changes the afternoon only (a pupil who went home at lunch, or came at lunch).
// Without this, a school with no gate would count every ticked pupil as 0.5, because the
// afternoon tab is closed once the register is confirmed.
export function nextHalves(part: Part, before: Halves, ticked: boolean): Halves {
  if (part === "afternoon") return { ...before, afternoon: ticked };
  if (!ticked) return before.morning ? { morning: false, afternoon: false } : before;
  return before.morning ? before : { morning: true, afternoon: true };
}

// Saves the ticks of one half of the day (the tab shown) and, with `confirm`, confirms the
// register. Every changed pupil is in the audit record with the old and new mark.
export async function saveRegister(
  actor: Actor,
  input: { armId: string; part: Part; presentIds: string[]; confirm: boolean },
  now = new Date(),
  db: Db = getDb(),
): Promise<{ changed: number }> {
  assertCan(actor, "attendance.take");
  if (!isPart(input.part)) throw new InputError("Choose morning or afternoon.");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const arm = await ownArm(tx, actor, input.armId);
      const { settings, clock } = await schoolNow(tx, now);
      await assertOpenDay(tx, clock.day, "Today");
      const [confirmed] = await tx
        .select({ day: classRegisters.day })
        .from(classRegisters)
        .where(and(eq(classRegisters.classArmId, input.armId), eq(classRegisters.day, clock.day)));
      const status = registerStatus(Boolean(confirmed), clock.day, clock, settings);
      if (status !== "open") {
        throw new InputError("This register is already confirmed. Ask Administration to correct a mark.");
      }
      const present = new Set(input.presentIds);
      const kids = await activePupils(tx, and(eq(pupils.classArmId, input.armId)));
      const marks = await marksFor(tx, clock.day, kids.map((k) => k.id));
      const changes: { pupil: string; was: MarkState; now: MarkState }[] = [];
      for (const pupil of kids) {
        const mark = marks.get(pupil.id);
        const before = { morning: mark?.morning ?? false, afternoon: mark?.afternoon ?? false };
        const after = nextHalves(input.part, before, present.has(pupil.id));
        if (after.morning === before.morning && after.afternoon === before.afternoon) continue;
        await writeMark(tx, { schoolId: actor.schoolId, pupil, day: clock.day, markedBy: actor.userId, ...after });
        changes.push({ pupil: pupil.name, was: markState(before), now: markState(after) });
      }
      if (input.confirm) {
        await tx.insert(classRegisters).values({ schoolId: actor.schoolId, classArmId: input.armId, day: clock.day, confirmedBy: actor.userId });
      }
      if (changes.length > 0 || input.confirm) {
        await auditAs(tx, actor, {
          action: input.confirm ? "register.confirmed" : "register.saved",
          summary: `${input.confirm ? "Confirmed" : "Saved"} the ${input.part} register for ${arm.label}, ${formatDay(clock.day)}`,
          recordType: "class_register",
          recordId: input.armId,
          recordLabel: `${arm.label} · ${clock.day}`,
          oldValue: changes.length ? Object.fromEntries(changes.map((c) => [c.pupil, c.was])) : undefined,
          newValue: changes.length ? Object.fromEntries(changes.map((c) => [c.pupil, c.now])) : { confirmed: true },
        });
      }
      return { changed: changes.length };
    },
    db,
  );
}
