// Attendance and gate QR (S6): who may do what (checked on the server), the gate family scan,
// late arrivals, early scan-out (half day = 0.5), the class register and its confirmation,
// automatic confirmation at the end of the day, corrections with audit, attendance settings,
// and tenant isolation for attendance_marks, class_registers and attendance_corrections.
// Acceptance (plan): scan a family of three, deselect one, see two present and one absent;
// early scan-out leaves morning only and counts 0.5.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { attendanceCorrections, attendanceMarks, auditLog, classArms, classRegisters, families, pupils } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { correctAttendance, correctionTarget, findPupilsForCorrection, listCorrections } from "@/features/attendance/corrections";
import { gateStats, lookupGateCode, recordGateScan } from "@/features/attendance/gate";
import { attendanceDay } from "@/features/attendance/overview";
import { getRegister, myRegisterArms, nextHalves, saveRegister } from "@/features/attendance/register";
import { setAttendanceSettings } from "@/features/attendance/settings";
import { attendanceTotals } from "@/features/attendance/totals";
import { setCalendarUsed, setOpenDay } from "@/features/calendar/open-days";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { createSession } from "@/features/setup/terms";
import { setClassTeacherArms } from "@/features/staff/assignments";
import { createStaff } from "@/features/staff/service";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const NO_ID = "00000000-0000-0000-0000-000000000000";
const MONDAY = "2026-12-07";
// Africa/Lagos (the default school time zone) is UTC+1 all year.
const at = (lagosTime: string, day = MONDAY) => new Date(`${day}T${lagosTime}:00+01:00`);

describe("attendance", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor;
  let office: Actor;
  let management: Actor;
  let director: Actor;
  let teacher: Actor;
  let otherTeacher: Actor;
  let gate: Actor;
  let parent: Actor;
  let otherAdmin: Actor;
  let armA: string;
  let armB: string;
  let qr: string;
  const kid: Record<string, { id: string; admissionNumber: string }> = {};

  const lastAudit = async () =>
    (await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db))[0];
  const stateOf = async (pupilId: string, now: Date) =>
    (await attendanceDay(admin, MONDAY, now, t.db)).absentees.find((p) => p.id === pupilId)?.state ?? "present";

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s6-att")).id;
    otherSchool = (await createSchool(t.db, "s6-other")).id;
    const make = async (email: string, groups: string[], id = school) =>
      actorFor(t.db, await createUser(t.db, id, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    office = await make("office@t.ng", ["administration"]);
    management = await make("mgmt@t.ng", ["management"]);
    director = await make("head@t.ng", ["director"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    otherTeacher = await make("teach2@t.ng", ["class_teacher"]);
    gate = await make("gate@t.ng", ["gate_staff"]);
    parent = await make("parent@t.ng", ["parent"]);
    otherAdmin = await make("other@t.ng", ["administrator"], otherSchool);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A", "B"] }, t.db)).id;
    const arms = await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, p4)), t.db);
    armA = arms.find((a) => a.name === "A")!.id;
    armB = arms.find((a) => a.name === "B")!.id;

    // Three Okafor children share one guardian phone, so one family and one QR card.
    const mother = { fullName: "Mrs Adaeze Okafor", relationship: "Mother", phone: "08035550142", email: "" };
    const add = async (firstName: string, lastName: string, classArmId: string, guardian = mother) =>
      createPupil(
        admin,
        { firstName, lastName, dateOfBirth: "2017-03-14", gender: "female", classArmId, admissionDate: "", homeAddress: "", guardian },
        t.db,
      );
    kid.amina = await add("Amina", "Okafor", armA);
    kid.bayo = await add("Bayo", "Okafor", armA);
    kid.chika = await add("Chika", "Okafor", armB);
    kid.daniel = await add("Daniel", "Eze", armA, { fullName: "Mr Eze", relationship: "Father", phone: "08035550999", email: "" });
    kid.esther = await add("Esther", "Bello", armA, { fullName: "Mrs Bello", relationship: "Mother", phone: "08035550777", email: "" });
    const [pupil] = await withSchool(school, (tx) => tx.select({ familyId: pupils.familyId }).from(pupils).where(eq(pupils.id, kid.amina.id)), t.db);
    const [family] = await withSchool(school, (tx) => tx.select().from(families).where(eq(families.id, pupil.familyId!)), t.db);
    qr = `FAMILY:${family.qrToken}`;

    // `teacher` is class teacher of Primary 4A; `otherTeacher` has no class.
    const staff = await createStaff(
      admin,
      { fullName: "Tunde Balogun", category: "teaching", position: "", phone: "", email: "", status: "active", userId: teacher.userId },
      t.db,
    );
    await setClassTeacherArms(admin, staff.id, [armA], t.db);
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("permissions are checked on the server", () => {
    const scan = (a: Actor) => lookupGateCode(a, qr, at("07:40"), t.db);
    const cases: [string, (a: Actor) => Promise<unknown>, () => Actor[]][] = [
      ["lookupGateCode", scan, () => [teacher, parent, director]],
      ["recordGateScan", (a) => recordGateScan(a, { direction: "in", pupilIds: [NO_ID] }, at("07:40"), t.db), () => [teacher, parent, director]],
      ["gateStats", (a) => gateStats(a, at("07:40"), t.db), () => [teacher, parent]],
      ["myRegisterArms", (a) => myRegisterArms(a, t.db), () => [gate, office, parent]],
      ["getRegister", (a) => getRegister(a, armA, at("09:00"), t.db), () => [gate, office, parent]],
      ["saveRegister", (a) => saveRegister(a, { armId: armA, part: "morning", presentIds: [], confirm: false }, at("09:00"), t.db), () => [gate, office, parent]],
      ["attendanceDay", (a) => attendanceDay(a, MONDAY, at("09:00"), t.db), () => [teacher, gate, parent]],
      ["listCorrections", (a) => listCorrections(a, t.db), () => [teacher, gate, director, parent]],
      ["findPupilsForCorrection", (a) => findPupilsForCorrection(a, "Okafor", t.db), () => [teacher, gate, director, parent]],
      ["correctionTarget", (a) => correctionTarget(a, NO_ID, MONDAY, at("09:00"), t.db), () => [teacher, gate, director, parent]],
      ["correctAttendance", (a) => correctAttendance(a, { pupilId: NO_ID, day: MONDAY, state: "present", reason: "x" }, at("09:00"), t.db), () => [teacher, gate, director, parent]],
      ["setAttendanceSettings", (a) => setAttendanceSettings(a, { timeZone: "Africa/Lagos", lateAfter: "08:00", dayEndsAt: "14:00" }, t.db), () => [office, gate, teacher]],
    ];
    for (const [name, call, refused] of cases) {
      it(`${name} is refused to groups without the permission`, async () => {
        for (const actor of refused()) await expect(call(actor)).rejects.toThrow(ForbiddenError);
      });
    }

    it("Gate Staff, Administration and Administrator may scan at the gate", async () => {
      for (const actor of [gate, office, admin]) expect((await scan(actor)).children).toHaveLength(3);
    });

    it("Administration, Management, Administrator and Director see the monitor", async () => {
      for (const actor of [office, management, admin, director]) expect((await attendanceDay(actor, MONDAY, at("09:00"), t.db)).openDay).toBe(true);
    });

    it("a class teacher may open only their own class register", async () => {
      expect((await myRegisterArms(teacher, t.db)).map((a) => a.id)).toEqual([armA]);
      await expect(getRegister(otherTeacher, armA, at("09:00"), t.db)).rejects.toThrow(ForbiddenError);
      await expect(getRegister(teacher, armB, at("09:00"), t.db)).rejects.toThrow(ForbiddenError);
    });
  });

  describe("gate scan (acceptance)", () => {
    it("a family card lists all three children; two arrive, the unticked one stays absent", async () => {
      const family = await lookupGateCode(gate, qr, at("07:45"), t.db);
      expect(family.children.map((c) => c.name).sort()).toEqual(["Amina Okafor", "Bayo Okafor", "Chika Okafor"]);
      const result = await recordGateScan(gate, { direction: "in", pupilIds: [kid.amina.id, kid.bayo.id] }, at("07:45"), t.db);
      expect(result.names.sort()).toEqual(["Amina Okafor", "Bayo Okafor"]);
      expect(result.stats).toEqual({ scanned: 2, late: 0 });

      const day = await attendanceDay(admin, MONDAY, at("07:50"), t.db);
      expect(day.totals.present).toBe(2);
      const absent = day.absentees.map((p) => p.name);
      expect(absent).toContain("Chika Okafor");
      expect(absent).not.toContain("Amina Okafor");
      expect(absent).not.toContain("Bayo Okafor");
    });

    it("a School ID typed by hand finds the family; a scan after the late time is Late", async () => {
      const family = await lookupGateCode(gate, kid.daniel.admissionNumber.toLowerCase(), at("08:20"), t.db);
      expect(family.children.map((c) => c.name)).toEqual(["Daniel Eze"]);
      const result = await recordGateScan(gate, { direction: "in", pupilIds: [kid.daniel.id] }, at("08:20"), t.db);
      expect(result.stats).toEqual({ scanned: 3, late: 1 });
      const day = await attendanceDay(admin, MONDAY, at("08:30"), t.db);
      expect(day.feed[0]).toMatchObject({ name: "Daniel Eze", time: "08:20", late: true });
    });

    it("a second scan-in keeps the first arrival time", async () => {
      await recordGateScan(gate, { direction: "in", pupilIds: [kid.amina.id] }, at("08:40"), t.db);
      const family = await lookupGateCode(gate, qr, at("08:41"), t.db);
      expect(family.children.find((c) => c.id === kid.amina.id)).toMatchObject({ arrived: "07:45", late: false });
    });

    it("an early scan-out leaves the morning only, which counts 0.5", async () => {
      const result = await recordGateScan(gate, { direction: "out", pupilIds: [kid.bayo.id] }, at("11:30"), t.db);
      expect(result.halfDay).toBe(true);
      expect(await stateOf(kid.bayo.id, at("11:31"))).toBe("morning");
      const totals = await attendanceTotals(school, [kid.bayo.id], MONDAY, MONDAY, t.db);
      expect(totals.get(kid.bayo.id)).toEqual({ openDays: 1, present: 0.5 });
    });

    it("a scan-out after the school day ends keeps the full day", async () => {
      const result = await recordGateScan(gate, { direction: "out", pupilIds: [kid.amina.id] }, at("14:30"), t.db);
      expect(result.halfDay).toBe(false);
      const totals = await attendanceTotals(school, [kid.amina.id], MONDAY, MONDAY, t.db);
      expect(totals.get(kid.amina.id)?.present).toBe(1);
    });

    it("refuses a day that is not a school day, and a card from another school", async () => {
      await expect(lookupGateCode(gate, qr, at("08:00", "2026-12-12"), t.db)).rejects.toThrow(/not a school day/);
      // The other school has no terms; give it this one open day so its gate reaches the card check.
      await setCalendarUsed(otherAdmin, false, t.db);
      await setOpenDay(otherAdmin, MONDAY, true, t.db);
      await expect(lookupGateCode(otherAdmin, qr, at("08:00"), t.db)).rejects.toThrow(/not a family card/);
      await expect(recordGateScan(gate, { direction: "in", pupilIds: [] }, at("08:00"), t.db)).rejects.toThrow(InputError);
    });
  });

  describe("class register", () => {
    it("what a tick means: morning tick = whole day, untick = absent, afternoon tab = afternoon only", () => {
      const none = { morning: false, afternoon: false };
      const all = { morning: true, afternoon: true };
      const morningOnly = { morning: true, afternoon: false };
      const lunchArrival = { morning: false, afternoon: true };
      expect(nextHalves("morning", none, true)).toEqual(all);
      expect(nextHalves("morning", morningOnly, true)).toEqual(morningOnly);
      expect(nextHalves("morning", all, false)).toEqual(none);
      expect(nextHalves("morning", lunchArrival, false)).toEqual(lunchArrival);
      expect(nextHalves("afternoon", all, false)).toEqual(morningOnly);
      expect(nextHalves("afternoon", none, true)).toEqual(lunchArrival);
    });

    it("shows gate scans ticked; ticking a pupil with no scan counts the whole day and is audited", async () => {
      const register = await getRegister(teacher, armA, at("09:00"), t.db);
      expect(register.status).toBe("open");
      const amina = register.rows.find((r) => r.id === kid.amina.id)!;
      expect(amina).toMatchObject({ scan: "07:45", morning: true });
      const esther = register.rows.find((r) => r.id === kid.esther.id)!;
      expect(esther).toMatchObject({ scan: "", morning: false });

      const ticked = register.rows.filter((r) => r.morning).map((r) => r.id);
      const saved = await saveRegister(teacher, { armId: armA, part: "morning", presentIds: [...ticked, kid.esther.id], confirm: false }, at("09:05"), t.db);
      expect(saved.changed).toBe(1);
      const entry = await lastAudit();
      expect(entry.action).toBe("register.saved");
      expect(entry.oldValue).toEqual({ "Esther Bello": "absent" });
      expect(entry.newValue).toEqual({ "Esther Bello": "present" });
    });

    it("confirming closes the register to the teacher", async () => {
      const register = await getRegister(teacher, armA, at("09:10"), t.db);
      const ticked = register.rows.filter((r) => r.morning).map((r) => r.id);
      await saveRegister(teacher, { armId: armA, part: "morning", presentIds: ticked, confirm: true }, at("09:10"), t.db);
      expect((await lastAudit()).action).toBe("register.confirmed");
      expect((await getRegister(teacher, armA, at("09:15"), t.db)).status).toBe("confirmed");
      await expect(
        saveRegister(teacher, { armId: armA, part: "afternoon", presentIds: [], confirm: false }, at("09:20"), t.db),
      ).rejects.toThrow(/already confirmed/);
    });

    it("an unconfirmed register is confirmed automatically when the school day ends", async () => {
      const before = await attendanceDay(admin, MONDAY, at("13:59"), t.db);
      expect(before.classes.find((c) => c.armId === armB)?.register).toBe("open");
      const after = await attendanceDay(admin, MONDAY, at("14:00"), t.db);
      expect(after.classes.find((c) => c.armId === armB)?.register).toBe("auto");
      expect(after.classes.find((c) => c.armId === armA)?.register).toBe("confirmed");
    });
  });

  describe("corrections", () => {
    it("Administration corrects a mark with a reason; it is listed and audited old → new", async () => {
      await correctAttendance(office, { pupilId: kid.chika.id, day: MONDAY, state: "present", reason: "Scanner offline at the gate" }, at("15:00"), t.db);
      const entry = await lastAudit();
      expect(entry.action).toBe("attendance.corrected");
      expect(entry.actorUserId).toBe(office.userId);
      expect(entry.oldValue).toEqual({ mark: "absent" });
      expect(entry.newValue).toEqual({ mark: "present", reason: "Scanner offline at the gate" });
      expect(await stateOf(kid.chika.id, at("15:01"))).toBe("present");
      const list = await listCorrections(management, t.db);
      expect(list[0]).toMatchObject({ pupil: "Chika Okafor", was: "absent", now: "present", reason: "Scanner offline at the gate" });
      expect((await correctionTarget(admin, kid.chika.id, MONDAY, at("15:02"), t.db))?.current).toBe("present");
    });

    it("refuses a missing reason, a future day, a closed day and an unchanged mark", async () => {
      const base = { pupilId: kid.chika.id, day: MONDAY, state: "absent", reason: "Left early" };
      await expect(correctAttendance(admin, { ...base, reason: "  " }, at("15:00"), t.db)).rejects.toThrow(/reason/);
      await expect(correctAttendance(admin, { ...base, day: "2026-12-08" }, at("15:00"), t.db)).rejects.toThrow(/not happened/);
      await expect(correctAttendance(admin, { ...base, day: "2026-12-05" }, at("15:00"), t.db)).rejects.toThrow(/not a school day/);
      await expect(correctAttendance(admin, { ...base, state: "present" }, at("15:00"), t.db)).rejects.toThrow(/already marked/);
    });

    it("finds pupils by name or School ID", async () => {
      expect((await findPupilsForCorrection(office, "okafor", t.db)).length).toBe(3);
      expect((await findPupilsForCorrection(office, kid.daniel.admissionNumber, t.db)).map((p) => p.name)).toEqual(["Daniel Eze"]);
    });
  });

  describe("attendance settings", () => {
    it("the Administrator changes the late time; audited; bad values refused", async () => {
      await setAttendanceSettings(admin, { timeZone: "Africa/Lagos", lateAfter: "08:30", dayEndsAt: "14:00" }, t.db);
      const entry = await lastAudit();
      expect(entry.action).toBe("attendance.settings_changed");
      expect(entry.newValue).toMatchObject({ lateAfter: "08:30" });
      // Daniel (08:20) is no longer late.
      expect((await gateStats(gate, at("16:00"), t.db)).late).toBe(0);
      await expect(setAttendanceSettings(admin, { timeZone: "Mars/Base", lateAfter: "08:00", dayEndsAt: "14:00" }, t.db)).rejects.toThrow(/time zone/);
      await expect(setAttendanceSettings(admin, { timeZone: "Africa/Lagos", lateAfter: "8am", dayEndsAt: "14:00" }, t.db)).rejects.toThrow(/late time/);
      await expect(setAttendanceSettings(admin, { timeZone: "Africa/Lagos", lateAfter: "15:00", dayEndsAt: "14:00" }, t.db)).rejects.toThrow(/end after/);
    });
  });

  describe("tenant isolation", () => {
    it("another school sees none of these marks, registers or corrections", async () => {
      const count = (id: string) =>
        withSchool(
          id,
          async (tx) => [
            (await tx.select().from(attendanceMarks)).length,
            (await tx.select().from(classRegisters)).length,
            (await tx.select().from(attendanceCorrections)).length,
          ],
          t.db,
        );
      const mine = await count(school);
      expect(mine.every((n) => n > 0)).toBe(true);
      expect(await count(otherSchool)).toEqual([0, 0, 0]);
      const other = await attendanceDay(otherAdmin, MONDAY, at("09:00"), t.db);
      expect(other.totals.expected).toBe(0);
      expect(await listCorrections(otherAdmin, t.db)).toEqual([]);
    });
  });
});
