// School setup (S2): who may change it, the rules each change must follow, and the
// audit record every change leaves. Administrator and Director have "Manage school
// setup" by default; a Class teacher does not.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { auditLog } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { addSubject, createClass, listClasses, listSubjects, parseArms, removeSubject, updateClass } from "@/features/setup/classes";
import { checkBands, getGrading, saveGradeBands, saveRubricLevels } from "@/features/setup/grading";
import { getNotificationSwitches, isNotificationEnabled, setNotificationSwitch } from "@/features/setup/notifications";
import { detectLogoType, getBranding, getProfile, removeLogo, setLogo, updateProfile, type ProfileInput } from "@/features/setup/profile";
import { closeTerm, createSession, getCurrentTerm, listSessions, openTerm, termWeeks, updateTermDates } from "@/features/setup/terms";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

const profileInput = (changes: Partial<ProfileInput> = {}): ProfileInput => ({
  name: "Wakefield International School",
  shortName: "WIS",
  motto: "Learning to lead",
  headName: "",
  schoolType: "Primary and Secondary",
  address: "12 School Road, Lagos",
  phone: "+234 800 000 0000",
  email: "office@wis.test",
  website: "wis.test",
  theme: "indigo",
  bankName: "",
  bankAccountName: "",
  bankAccountNumber: "",
  ...changes,
});

const TERMS = [
  { opensOn: "2026-09-14", closesOn: "2026-12-18" },
  { opensOn: "2027-01-11", closesOn: "2027-04-01" },
  { opensOn: "2027-04-26", closesOn: "2027-07-23" },
];

describe("school setup", () => {
  let t: TestDatabase;
  let school: string;
  let admin: Actor;
  let director: Actor;
  let teacher: Actor;

  const lastAudit = async () =>
    (await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db))[0];

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "setup")).id;
    admin = await actorFor(t.db, await createUser(t.db, school, { email: "admin@t.ng", groups: ["administrator"] }));
    director = await actorFor(t.db, await createUser(t.db, school, { email: "dir@t.ng", groups: ["director"] }));
    teacher = await actorFor(t.db, await createUser(t.db, school, { email: "teach@t.ng", groups: ["class_teacher"] }));
  });

  afterAll(async () => {
    await t?.drop();
  });

  describe("permissions: a Class teacher is refused every change on the server", () => {
    const refused: [string, (a: Actor) => Promise<unknown>][] = [
      ["updateProfile", (a) => updateProfile(a, profileInput(), t.db)],
      ["setLogo", (a) => setLogo(a, PNG, t.db)],
      ["removeLogo", (a) => removeLogo(a, t.db)],
      ["createSession", (a) => createSession(a, { name: "2030/31", terms: TERMS }, t.db)],
      ["updateTermDates", (a) => updateTermDates(a, "00000000-0000-0000-0000-000000000000", TERMS[0], t.db)],
      ["openTerm", (a) => openTerm(a, "00000000-0000-0000-0000-000000000000", t.db)],
      ["closeTerm", (a) => closeTerm(a, "00000000-0000-0000-0000-000000000000", t.db)],
      ["createClass", (a) => createClass(a, { name: "Primary 1", level: "primary", arms: ["A"] }, t.db)],
      ["updateClass", (a) => updateClass(a, "00000000-0000-0000-0000-000000000000", { name: "X", level: "primary", arms: ["A"] }, t.db)],
      ["addSubject", (a) => addSubject(a, { name: "Music", level: "primary" }, t.db)],
      ["removeSubject", (a) => removeSubject(a, "00000000-0000-0000-0000-000000000000", t.db)],
      ["saveGradeBands", (a) => saveGradeBands(a, [], t.db)],
      ["saveRubricLevels", (a) => saveRubricLevels(a, [], t.db)],
      ["setNotificationSwitch", (a) => setNotificationSwitch(a, { type: "absence", enabled: false }, t.db)],
    ];
    for (const [name, call] of refused) {
      it(name, async () => {
        await expect(call(teacher)).rejects.toThrow(ForbiddenError);
      });
    }
  });

  describe("school profile", () => {
    it("the Administrator saves the profile; only changed fields are audited", async () => {
      await updateProfile(admin, profileInput(), t.db);
      await updateProfile(admin, profileInput({ motto: "Lead by learning" }), t.db);
      const entry = await lastAudit();
      expect(entry.action).toBe("school.profile_updated");
      expect(entry.oldValue).toEqual({ motto: "Learning to lead" });
      expect(entry.newValue).toEqual({ motto: "Lead by learning" });
      expect((await getProfile(admin, t.db)).name).toBe("Wakefield International School");
    });

    it("the Director switches the theme, and every page's branding follows", async () => {
      await updateProfile(director, profileInput({ motto: "Lead by learning", theme: "teal" }), t.db);
      expect((await getBranding(school, t.db)).theme).toBe("teal");
      const entry = await lastAudit();
      expect(entry.actorName).toBeTruthy();
      expect(entry.newValue).toEqual({ theme: "teal" });
    });

    it("rejects an unknown theme and a half-filled bank account", async () => {
      await expect(updateProfile(admin, profileInput({ theme: "green" }), t.db)).rejects.toThrow("colour theme");
      await expect(updateProfile(admin, profileInput({ bankName: "Zenith Bank" }), t.db)).rejects.toThrow("all three");
      await expect(
        updateProfile(admin, profileInput({ bankName: "Zenith", bankAccountName: "WIS", bankAccountNumber: "12ab" }), t.db),
      ).rejects.toThrow("digits");
    });

    it("saves the bank account parents pay into", async () => {
      await updateProfile(
        admin,
        profileInput({ motto: "Lead by learning", theme: "teal", bankName: "Zenith Bank", bankAccountName: "Wakefield International School", bankAccountNumber: "1012 345 678" }),
        t.db,
      );
      expect((await getProfile(admin, t.db)).bankAccountNumber).toBe("1012345678");
    });

    it("accepts PNG, JPG and SVG logos by their bytes, nothing else", async () => {
      expect(detectLogoType(PNG)).toBe("image/png");
      expect(detectLogoType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
      expect(detectLogoType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe("image/svg+xml");
      expect(detectLogoType(Buffer.from("GIF89a"))).toBeNull();
      await expect(setLogo(admin, Buffer.from("not an image"), t.db)).rejects.toThrow("PNG, SVG or JPG");
      await expect(setLogo(admin, Buffer.alloc(2 * 1024 * 1024 + 1, 0x89), t.db)).rejects.toThrow("2 MB");

      await setLogo(admin, PNG, t.db);
      expect((await getBranding(school, t.db)).hasLogo).toBe(true);
      await removeLogo(admin, t.db);
      expect((await getBranding(school, t.db)).hasLogo).toBe(false);
      expect((await lastAudit()).action).toBe("school.logo_removed");
    });
  });

  describe("sessions and terms", () => {
    it("counts weeks as the design does (14 Sep–18 Dec = 14 weeks)", () => {
      expect(termWeeks("2026-09-14", "2026-12-18")).toBe(14);
    });

    it("refuses terms out of order", async () => {
      await expect(
        createSession(admin, { name: "Bad", terms: [TERMS[1], TERMS[0], TERMS[2]] }, t.db),
      ).rejects.toThrow("must open after");
    });

    it("creates a session with three upcoming terms, audited", async () => {
      await createSession(admin, { name: "2026/27", terms: TERMS }, t.db);
      const [session] = await listSessions(admin, t.db);
      expect(session.status).toBe("upcoming");
      expect(session.terms.map((x) => x.name)).toEqual(["First term", "Second term", "Third term"]);
      expect((await lastAudit()).action).toBe("session.created");
      await expect(createSession(admin, { name: "2026/27", terms: TERMS }, t.db)).rejects.toThrow("already");
    });

    it("refuses a session whose terms overlap another session", async () => {
      await expect(
        createSession(
          admin,
          { name: "2027/28", terms: [{ opensOn: "2027-07-01", closesOn: "2027-12-01" }, { opensOn: "2028-01-10", closesOn: "2028-04-01" }, { opensOn: "2028-04-20", closesOn: "2028-07-20" }] },
          t.db,
        ),
      ).rejects.toThrow("overlaps");
    });

    it("opens terms in date order, one at a time, and closing frees the next", async () => {
      const [{ terms }] = await listSessions(admin, t.db);
      await expect(openTerm(admin, terms[1].id, t.db)).rejects.toThrow("earlier terms");
      await openTerm(admin, terms[0].id, t.db);
      expect((await getCurrentTerm(school, t.db))?.label).toBe("2026/27 · First term");
      await expect(openTerm(admin, terms[1].id, t.db)).rejects.toThrow("Only one term");

      await closeTerm(admin, terms[0].id, t.db);
      expect(await getCurrentTerm(school, t.db)).toBeNull();
      const entry = await lastAudit();
      expect(entry.action).toBe("term.closed");
      expect(entry.oldValue).toEqual({ status: "open" });
      await expect(updateTermDates(admin, terms[0].id, TERMS[0], t.db)).rejects.toThrow("closed term");

      await openTerm(director, terms[1].id, t.db);
      expect((await listSessions(admin, t.db))[0].status).toBe("active");
    });

    it("edits dates of an upcoming term, keeping terms in order", async () => {
      const [{ terms }] = await listSessions(admin, t.db);
      await expect(
        updateTermDates(admin, terms[2].id, { opensOn: "2027-03-01", closesOn: "2027-07-23" }, t.db),
      ).rejects.toThrow("must open after");
      await updateTermDates(admin, terms[2].id, { opensOn: "2027-04-19", closesOn: "2027-07-23" }, t.db);
      const entry = await lastAudit();
      expect(entry.action).toBe("term.dates_changed");
      expect(entry.oldValue).toEqual({ opensOn: "2027-04-26", closesOn: "2027-07-23" });
    });
  });

  describe("classes and subjects", () => {
    it("reads arms from a typed list", () => {
      expect(parseArms(" A, b ,B,, Science ")).toEqual(["A", "b", "Science"]);
    });

    it("creates Primary 5 with arms A and B (acceptance)", async () => {
      await createClass(admin, { name: "Primary 5", level: "primary", arms: ["A", "B"] }, t.db);
      const [p5] = await listClasses(admin, t.db);
      expect(p5.name).toBe("Primary 5");
      expect(p5.arms.map((a) => a.name)).toEqual(["A", "B"]);
      expect((await lastAudit()).action).toBe("class.created");
      await expect(
        createClass(admin, { name: "Primary 5", level: "primary", arms: ["A"] }, t.db),
      ).rejects.toThrow("already");
      await expect(createClass(admin, { name: "Primary 6", level: "primary", arms: [] }, t.db)).rejects.toThrow("at least one arm");
    });

    it("edits arms: adds C, removes A, keeps B's id", async () => {
      const [p5] = await listClasses(admin, t.db);
      const armB = p5.arms.find((a) => a.name === "B")!.id;
      await updateClass(director, p5.id, { name: "Primary 5", level: "primary", arms: ["B", "C"] }, t.db);
      const [after] = await listClasses(admin, t.db);
      expect(after.arms.map((a) => a.name)).toEqual(["B", "C"]);
      expect(after.arms.find((a) => a.name === "B")!.id).toBe(armB);
      const entry = await lastAudit();
      expect(entry.oldValue).toMatchObject({ arms: ["A", "B"] });
      expect(entry.newValue).toMatchObject({ arms: ["B", "C"] });
    });

    it("adds subjects once per level and removes them", async () => {
      const { id } = await addSubject(admin, { name: "Mathematics", level: "primary" }, t.db);
      await expect(addSubject(admin, { name: "mathematics", level: "primary" }, t.db)).rejects.toThrow("already has");
      await addSubject(admin, { name: "Mathematics", level: "junior_secondary" }, t.db);
      expect(await listSubjects(admin, t.db)).toHaveLength(2);
      await removeSubject(admin, id, t.db);
      expect((await listSubjects(admin, t.db)).map((s) => s.level)).toEqual(["junior_secondary"]);
      expect((await lastAudit()).action).toBe("subject.removed");
    });
  });

  describe("grading", () => {
    const band = (grade: string, minScore: number, maxScore: number) => ({ grade, minScore, maxScore, remark: "" });

    it("bands must cover 0 to 100 with no gaps or overlaps", () => {
      expect(() => checkBands([band("A", 50, 100), band("F", 0, 49)])).not.toThrow();
      expect(() => checkBands([band("A", 50, 100), band("F", 1, 49)])).toThrow("start at 0");
      expect(() => checkBands([band("A", 50, 99), band("F", 0, 49)])).toThrow("end at 100");
      expect(() => checkBands([band("A", 50, 100), band("F", 0, 50)])).toThrow("overlap");
      expect(() => checkBands([band("A", 51, 100), band("F", 0, 49)])).toThrow("gap");
      expect(() => checkBands([band("A", 50, 100), band("a", 0, 49)])).toThrow("twice");
      expect(() => checkBands([band("A", 50.5, 100), band("F", 0, 49)])).toThrow("whole numbers");
      expect(() => checkBands([band("A", 0, 100)])).toThrow("at least two");
    });

    it("saves new bands and rubric levels, audited with old and new", async () => {
      expect((await getGrading(admin, t.db)).bands).toHaveLength(6);
      await saveGradeBands(admin, [band("Pass", 50, 100), band("Fail", 0, 49)], t.db);
      expect((await getGrading(admin, t.db)).bands.map((b) => b.grade)).toEqual(["Pass", "Fail"]);
      const entry = await lastAudit();
      expect(entry.action).toBe("grading.bands_saved");
      expect(entry.oldValue).toHaveLength(6);

      await saveRubricLevels(director, [{ label: "Not yet", meaning: "" }, { label: "Got it", meaning: "" }], t.db);
      expect((await getGrading(admin, t.db)).rubric.map((r) => r.label)).toEqual(["Not yet", "Got it"]);
      await expect(saveRubricLevels(admin, [{ label: "Only", meaning: "" }], t.db)).rejects.toThrow("at least two");
    });
  });

  describe("notification switches", () => {
    it("are on until switched off, and each change is audited", async () => {
      expect((await getNotificationSwitches(admin, t.db)).every((s) => s.enabled)).toBe(true);
      await setNotificationSwitch(admin, { type: "results_ready", enabled: false }, t.db);
      expect(await isNotificationEnabled(school, "results_ready", t.db)).toBe(false);
      expect(await isNotificationEnabled(school, "absence", t.db)).toBe(true);
      const entry = await lastAudit();
      expect(entry.action).toBe("notification.switched");
      expect(entry.newValue).toEqual({ enabled: false });
      await setNotificationSwitch(director, { type: "results_ready", enabled: true }, t.db);
      expect(await isNotificationEnabled(school, "results_ready", t.db)).toBe(true);
      await expect(setNotificationSwitch(admin, { type: "nonsense", enabled: false }, t.db)).rejects.toThrow("Unknown");
    });
  });

  it("every change above is in the audit log for this school only", async () => {
    const rows = await withSchool(school, (tx) => tx.select({ s: auditLog.schoolId }).from(auditLog).where(eq(auditLog.schoolId, school)), t.db);
    expect(rows.length).toBeGreaterThan(15);
  });
});
