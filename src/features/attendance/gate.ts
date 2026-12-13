// The gate scanner (Figma A06 Gate, plan S6). A family QR card ("FAMILY:<token>", printed in S3)
// brings up every child of the family, all ticked; the gate staff untick a child who is not
// there, then press Arrived or Leaving.
//   Arrived: morning and afternoon present (first scan time kept, for Late).
//   Leaving before the school day ends: the afternoon is removed, so the day counts 0.5.
import { and, eq, ilike, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { attendanceMarks, families, pupils } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { timeAt } from "./clock";
import { activePupils, assertOpenDay, marksFor, writeMark } from "./shared";
import { dayHasEnded, isLate, schoolNow, type AttendanceSettings } from "./settings";
import { PUPIL_PREFIX, STAFF_PREFIX } from "@/features/id-cards/rules";
import { pupilForCardToken } from "@/features/id-cards/service";
import { staffForCardToken } from "@/features/id-cards/staff-cards";

export type GateChild = { id: string; name: string; className: string; arrived: string; left: string; late: boolean };
export type GateFamily = { title: string; children: GateChild[] };
export type GateStats = { scanned: number; late: number };
export type GateResult = { direction: "in" | "out"; names: string[]; time: string; halfDay: boolean; stats: GateStats };

const FAMILY_PREFIX = "FAMILY:";

// Which pupils the scanned or typed code brings up: a family QR (every child), a pupil's own ID
// card QR (S21: just that child), or a pupil's School ID typed by hand ("Enter pupil manually"),
// which brings up that pupil's whole family.
async function findFamilyPupilIds(tx: TenantTx, code: string): Promise<{ title: string; ids: string[] }> {
  if (code.toUpperCase().startsWith(PUPIL_PREFIX)) {
    const pupilId = await pupilForCardToken(tx, code.slice(PUPIL_PREFIX.length).trim());
    const [pupil] = await tx.select({ firstName: pupils.firstName, lastName: pupils.lastName }).from(pupils).where(eq(pupils.id, pupilId));
    return { title: pupil ? `${pupil.firstName} ${pupil.lastName}` : "", ids: [pupilId] };
  }
  if (code.toUpperCase().startsWith(FAMILY_PREFIX)) {
    const token = code.slice(FAMILY_PREFIX.length).trim();
    const [family] = await tx.select({ id: families.id, name: families.name }).from(families).where(eq(families.qrToken, token));
    if (!family) throw new InputError("This QR code is not a family card of this school.");
    const kids = await tx.select({ id: pupils.id }).from(pupils).where(eq(pupils.familyId, family.id));
    return { title: family.name, ids: kids.map((k) => k.id) };
  }
  const [pupil] = await tx
    .select({ id: pupils.id, familyId: pupils.familyId, firstName: pupils.firstName, lastName: pupils.lastName })
    .from(pupils)
    .where(ilike(pupils.admissionNumber, code));
  if (!pupil) throw new InputError(`No pupil has the School ID “${code}”.`);
  if (!pupil.familyId) return { title: `${pupil.firstName} ${pupil.lastName}`, ids: [pupil.id] };
  const [family] = await tx.select({ name: families.name }).from(families).where(eq(families.id, pupil.familyId));
  const kids = await tx.select({ id: pupils.id }).from(pupils).where(eq(pupils.familyId, pupil.familyId));
  return { title: family?.name ?? "", ids: kids.map((k) => k.id) };
}

// Counted by the database (one row back, not every arrival): each scan shows these numbers,
// and a large school has thousands of arrivals by 8 o'clock. "Late" is the same rule as
// isLate: the arrival time at the school ("HH:MM") is after lateAfter.
async function statsFor(tx: TenantTx, day: string, settings: AttendanceSettings): Promise<GateStats> {
  const local = sql`to_char(${attendanceMarks.arrivedAt} at time zone ${settings.timeZone}, 'HH24:MI')`;
  const [row] = await tx
    .select({ scanned: sql<number>`count(*)::int`, late: sql<number>`(count(*) filter (where ${local} > ${settings.lateAfter}))::int` })
    .from(attendanceMarks)
    .where(and(eq(attendanceMarks.day, day), isNotNull(attendanceMarks.arrivedAt)));
  return { scanned: row?.scanned ?? 0, late: row?.late ?? 0 };
}

export async function gateStats(actor: Actor, now = new Date(), db: Db = getDb()): Promise<GateStats> {
  assertCan(actor, "attendance.gate");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { settings, clock } = await schoolNow(tx, now);
      return statsFor(tx, clock.day, settings);
    },
    db,
  );
}

export async function lookupGateCode(actor: Actor, rawCode: string, now = new Date(), db: Db = getDb()): Promise<GateFamily> {
  assertCan(actor, "attendance.gate");
  const code = rawCode.trim();
  if (!code) throw new InputError("Scan a family or ID card, or type a School ID.");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      // S23 staff card: say whose it is, whatever the day; staff arrivals are not recorded here.
      if (code.toUpperCase().startsWith(STAFF_PREFIX)) {
        const person = await staffForCardToken(tx, code.slice(STAFF_PREFIX.length).trim());
        throw new InputError(`Staff card: ${[person.name, person.position].filter(Boolean).join(", ")}. Staff arrivals are not recorded here.`);
      }
      const { settings, clock } = await schoolNow(tx, now);
      await assertOpenDay(tx, clock.day, "Today");
      const family = await findFamilyPupilIds(tx, code);
      const kids = family.ids.length ? await activePupils(tx, and(inArray(pupils.id, family.ids))) : [];
      if (kids.length === 0) throw new InputError("This family has no pupils at school now.");
      const marks = await marksFor(tx, clock.day, kids.map((k) => k.id));
      return {
        title: family.title,
        children: kids.map((k) => {
          const mark = marks.get(k.id);
          const arrived = timeAt(mark?.arrivedAt ?? null, settings.timeZone);
          return { id: k.id, name: k.name, className: k.className, arrived, left: timeAt(mark?.leftAt ?? null, settings.timeZone), late: isLate(arrived, settings) };
        }),
      };
    },
    db,
  );
}

export async function recordGateScan(
  actor: Actor,
  input: { direction: "in" | "out"; pupilIds: string[] },
  now = new Date(),
  db: Db = getDb(),
): Promise<GateResult> {
  assertCan(actor, "attendance.gate");
  if (input.direction !== "in" && input.direction !== "out") throw new InputError("Choose Arrived or Leaving.");
  const ids = [...new Set(input.pupilIds)];
  if (ids.length === 0) throw new InputError("Tick at least one child.");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { settings, clock } = await schoolNow(tx, now);
      await assertOpenDay(tx, clock.day, "Today");
      const kids = await activePupils(tx, and(inArray(pupils.id, ids)));
      if (kids.length !== ids.length) throw new InputError("One of these pupils is no longer at the school. Scan the card again.");
      const ended = dayHasEnded(clock.day, clock, settings);
      for (const pupil of kids) {
        const base = { schoolId: actor.schoolId, pupil, day: clock.day, markedBy: actor.userId };
        if (input.direction === "in") {
          await writeMark(tx, { ...base, morning: true, afternoon: true, arrivedAt: now, leftAt: null });
        } else {
          // Leaving without an arrival scan: the child was at school, so the morning counts.
          await writeMark(tx, { ...base, morning: true, ...(ended ? {} : { afternoon: false }), leftAt: now });
        }
      }
      // Late is shown at the gate, so the scan result needs the fresh totals.
      const stats = await statsFor(tx, clock.day, settings);
      return {
        direction: input.direction,
        names: kids.map((k) => k.name),
        time: clock.time,
        halfDay: input.direction === "out" && !ended,
        stats,
      };
    },
    db,
  );
}

