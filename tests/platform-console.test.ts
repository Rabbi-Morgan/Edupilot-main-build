// Platform Console core (plan S19, docs/PLATFORM-CONSOLE.md): owner and Support accounts kept
// apart from school accounts, two-step sign-in, the schools list and search, Add school in one
// transaction (standard groups from the insert trigger, licence, first Administrator invited,
// everything audited), status with a reason (suspended: no sign-in, the gate keeps recording),
// feature switches the school app obeys, Import schools, and a school account can never reach
// the console.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  auditLog,
  groups,
  onboardingFiles,
  platformAudit,
  platformLicences,
  platformOwners,
  platformSessions,
  schoolProfiles,
  schools,
  staff,
  userGroups,
  userPasswords,
  users,
} from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { findOpenLink, spendPasswordLink } from "@/features/auth/account-links";
import { hashPassword } from "@/features/auth/password";
import { findSession } from "@/features/auth/sessions";
import { signInWithPassword } from "@/features/auth/sign-in";
import { devOutbox } from "@/features/email/send";
import { loadActor } from "@/features/permissions/actor";
import {
  findOwner,
  findPendingOwner,
  LOCK_MINUTES,
  makeOwner,
  MAX_FAILED,
  passwordLinkOpen,
  setOwnerPassword,
  signInOwner,
  type Owner,
} from "@/features/platform/accounts";
import { checkPupilFile } from "@/features/platform/onboarding-file";
import { tickState } from "@/features/platform/operations";
import { checkSchoolFile, importSchools } from "@/features/platform/school-import";
import {
  addSchool,
  checkAdminStep,
  checkLicenceStep,
  checkSchoolStep,
  getSchool,
  listSchools,
  resendAdminInvitation,
  saveFeatures,
  schoolTotals,
  setSchoolStatus,
  slugFromName,
  slugProblem,
  type NewSchool,
} from "@/features/platform/schools";
import { codeForStep, matchCode, stepAt } from "@/features/platform/totp";
import { confirmTwoStepSetup, passSecondStep, twoStepSetup } from "@/features/platform/two-step";
import { allowedPermissions, type Features } from "@/features/school-features/rules";
import { imageSize } from "@/lib/image-size";
import { InputError } from "@/lib/input-error";
import { createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const GOOD = "lantern-orchard-47";
const ALL_ON: Features = { gate: true, fees: true, payroll: true, idCards: true, landscapeCards: true, sms: true, parentPortal: true };

function newSchool(name: string, slug: string, adminEmail: string): NewSchool {
  return {
    school: checkSchoolStep({ name, idPrefix: "GFA", slug, level: "Primary and secondary", pupilsExpected: "420", town: "Lagos", phone: "0801 000 0000" }),
    licence: checkLicenceStep({ kind: "one_time", yearOneEndsOn: "2099-01-14", licenceFee: "₦650,000", maintenanceFee: "120000" }),
    admin: checkAdminStep({ firstName: "Ngozi", lastName: "Eze", email: adminEmail, phone: "0802 000 0000", username: "" }),
  };
}

describe("rules (no database)", () => {
  it("suggests and checks web addresses", () => {
    expect(slugFromName("Greenfield Academy, Lekki!")).toBe("greenfield-academy-lekki");
    expect(slugProblem("greenfield")).toBeNull();
    expect(slugProblem("Greenfield")).not.toBeNull();
    expect(slugProblem("ab")).not.toBeNull();
    expect(slugProblem("console")).toContain("kept for Edupilot");
  });

  it("checks each Add school step", () => {
    expect(() => checkSchoolStep({ name: "Greenfield", idPrefix: "G", slug: "greenfield", level: "Primary", pupilsExpected: "", town: "", phone: "" })).toThrow(/prefix/);
    expect(() => checkSchoolStep({ name: "Greenfield", idPrefix: "GFA", slug: "greenfield", level: "Uni", pupilsExpected: "", town: "", phone: "" })).toThrow(/level/);
    expect(() => checkLicenceStep({ kind: "one_time", yearOneEndsOn: "2001-01-01", licenceFee: "", maintenanceFee: "" })).toThrow(/after today/);
    expect(checkLicenceStep({ kind: "annual", yearOneEndsOn: "14/01/2099", licenceFee: "₦ 650,000", maintenanceFee: "" })).toMatchObject({ licenceFee: 650000, yearOneEndsOn: "2099-01-14" });
    expect(() => checkAdminStep({ firstName: "Ngozi", lastName: "", email: "n@x.test", phone: "", username: "" })).toThrow(InputError);
  });

  it("tells a stopped message tick in production, and not in development", () => {
    const now = new Date("2026-12-13T10:00:00Z");
    expect(tickState(new Date("2026-12-13T09:58:00Z"), now, true)).toBe("ok");
    expect(tickState(new Date("2026-12-13T09:30:00Z"), now, true)).toBe("delayed");
    expect(tickState(null, now, true)).toBe("down");
    expect(tickState(null, now, false)).toBe("off");
  });

  it("makes authenticator codes as RFC 6238 says, and refuses a code used before", () => {
    // RFC 6238 test secret "12345678901234567890" in base32; at 59 seconds the 8-digit code is 94287082.
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(codeForStep(secret, 1)).toBe("287082");
    const now = new Date(59_000);
    expect(matchCode(secret, "287 082", now, null)).toBe(1);
    expect(matchCode(secret, "287082", now, 1)).toBeNull();
    expect(matchCode(secret, "000000", now, null)).toBeNull();
  });

  it("feature switches and suspension take permissions away", () => {
    const perms = ["fees.view", "payments.confirm", "attendance.gate", "pupils.view", "portal.view"];
    expect([...allowedPermissions(perms, { status: "active", features: { ...ALL_ON, fees: false } })].sort()).toEqual(["attendance.gate", "portal.view", "pupils.view"]);
    expect([...allowedPermissions(perms, { status: "active", features: { ...ALL_ON, gate: false, parentPortal: false } })]).not.toContain("attendance.gate");
    expect([...allowedPermissions(perms, { status: "suspended", features: ALL_ON })]).toEqual(["attendance.gate"]);
    expect(allowedPermissions(perms, { status: "suspended", features: { ...ALL_ON, gate: false } }).size).toBe(0);
  });

  it("checks the pupil file of Add school step 4 without a school", () => {
    const header = ["admission_number", "first_name", "last_name", "date_of_birth", "gender", "class", "arm", "guardian_name", "guardian_phone", "guardian_email"];
    const check = checkPupilFile([
      header,
      ["", "Amina", "Okafor", "14/03/2017", "Female", "Primary 4", "A", "Mrs Okafor", "0803 555 0142", "ada@x.test"],
      ["", "Tunde", "", "14/03/2017", "Male", "Primary 4", "A", "Mr Bello", "0803 555 0143", ""],
      ["", "Kemi", "Ade", "not a date", "Female", "Primary 4", "A", "Mrs Ade", "0803 555 0144", ""],
    ]);
    expect(check).toMatchObject({ rowsReady: 1, rowsToFix: 2 });
    expect(check.problems.map((p) => p.row)).toEqual([3, 4]);
    expect(check.csv.split("\n")[0]).toContain("admission_number,first_name");
    expect(() => checkPupilFile([["first_name"], ["Amina"]])).toThrow(/missing these columns/);
  });

  it("reads a PNG's size from its header", () => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(320, 16);
    png.writeUInt32BE(310, 20);
    expect(imageSize(png)).toEqual({ width: 320, height: 310 });
  });
});

describe("Platform Console (database)", () => {
  let t: TestDatabase;
  let owner: Owner;
  // Each authenticator code must be newer than the last one used, so the test clock moves on.
  let clock = Date.now();
  const tick = () => new Date((clock += 31_000));
  const secrets = new Map<string, string>();

  // Password, then the authenticator code (set up the first time). Returns the session token.
  async function signInFully(email: string): Promise<string> {
    const token = await signInOwner({ email, password: GOOD }, new Date(), t.db);
    expect(await findOwner(token, t.db)).toBeNull();
    const pending = (await findPendingOwner(token, t.db))!;
    const now = tick();
    if (!pending.twoStepOn) {
      const setup = await twoStepSetup(pending, t.db);
      secrets.set(pending.id, setup.secret);
      const codes = await confirmTwoStepSetup(pending, codeForStep(setup.secret, stepAt(now)), now, t.db);
      expect(codes).toHaveLength(10);
    } else {
      await passSecondStep(pending, codeForStep(secrets.get(pending.id)!, stepAt(now)), now, t.db);
    }
    return token;
  }

  async function makeAndSignIn(name: string, email: string, role: "owner" | "support" = "owner"): Promise<Owner> {
    const made = await makeOwner(name, email, t.db, new Date(), role);
    await setOwnerPassword(made.token, GOOD, GOOD, new Date(), t.db);
    return (await findOwner(await signInFully(email), t.db))!;
  }

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await makeAndSignIn("Omobolaji Faruq", "Owner@Edupilot.test");
    expect(owner).toMatchObject({ fullName: "Omobolaji Faruq", email: "owner@edupilot.test", role: "owner" });
  });

  afterAll(async () => {
    await t?.drop();
  });

  it("the owner's password link works once and only half-opens a session", async () => {
    const made = await makeOwner("Omobolaji Faruq", "owner@edupilot.test", t.db);
    const token = await setOwnerPassword(made.token, GOOD, GOOD, new Date(), t.db);
    expect(await findOwner(token, t.db)).toBeNull();
    expect(await findPendingOwner(token, t.db)).toMatchObject({ twoStepOn: true });
    expect(await passwordLinkOpen(made.token, new Date(), t.db)).toBe(false);
    await expect(setOwnerPassword(made.token, GOOD, GOOD, new Date(), t.db)).rejects.toThrow(InputError);
    const again = await makeOwner("Omobolaji Faruq", "owner@edupilot.test", t.db);
    await expect(setOwnerPassword(again.token, "password1234", "password1234", new Date(), t.db)).rejects.toThrow(InputError);
    expect(await passwordLinkOpen(again.token, new Date(), t.db)).toBe(true);
  });

  it("asks for the authenticator code, takes a recovery code once, and locks after wrong codes", async () => {
    const made = await makeOwner("Second Owner", "second@edupilot.test", t.db);
    await setOwnerPassword(made.token, GOOD, GOOD, new Date(), t.db);
    const first = await signInOwner({ email: "second@edupilot.test", password: GOOD }, new Date(), t.db);
    const pending = (await findPendingOwner(first, t.db))!;
    const setup = await twoStepSetup(pending, t.db);
    const now = tick();
    await expect(confirmTwoStepSetup(pending, "000000", now, t.db)).rejects.toThrow(/does not match/);
    const codes = await confirmTwoStepSetup(pending, codeForStep(setup.secret, stepAt(now)), now, t.db);
    expect(await findOwner(first, t.db)).not.toBeNull();

    // A recovery code works once.
    const second = await signInOwner({ email: "second@edupilot.test", password: GOOD }, new Date(), t.db);
    await passSecondStep((await findPendingOwner(second, t.db))!, codes[0].toUpperCase(), tick(), t.db);
    expect(await findOwner(second, t.db)).not.toBeNull();
    const third = await signInOwner({ email: "second@edupilot.test", password: GOOD }, new Date(), t.db);
    const pending3 = (await findPendingOwner(third, t.db))!;
    await expect(passSecondStep(pending3, codes[0], tick(), t.db)).rejects.toThrow(InputError);

    // Wrong codes lock the account, like wrong passwords (one wrong code was just used above).
    const at = tick();
    for (let i = 2; i < MAX_FAILED; i++) await expect(passSecondStep(pending3, "123456", at, t.db)).rejects.toThrow(/does not match/);
    await expect(passSecondStep(pending3, "123456", at, t.db)).rejects.toThrow(/does not match/);
    await expect(passSecondStep(pending3, codeForStep(setup.secret, stepAt(at)), at, t.db)).rejects.toThrow(/Too many/);
    const later = new Date(at.getTime() + (LOCK_MINUTES + 1) * 60_000);
    await expect(signInOwner({ email: "second@edupilot.test", password: GOOD }, later, t.db)).resolves.toBeTypeOf("string");
    const actions = (await t.db.select({ action: platformAudit.action }).from(platformAudit)).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["owner.password_set", "owner.two_step_on", "owner.signed_in", "owner.locked"]));
  });

  it("lists every school with its counts, and searches by name or web address", async () => {
    const a = await createSchool(t.db, "list-a");
    await createSchool(t.db, "list-b");
    await createUser(t.db, a.id, { email: "head@list-a.test", groups: ["administrator"] });
    const rows = await listSchools(owner, {}, t.db);
    expect(rows.map((r) => r.slug)).toEqual(expect.arrayContaining(["list-a", "list-b"]));
    expect(rows.find((r) => r.slug === "list-a")).toMatchObject({ status: "active", pupils: 0, activeAdmins: 1 });
    expect(schoolTotals(rows).active).toBeGreaterThanOrEqual(2);
    expect((await listSchools(owner, { q: "LIST-A" }, t.db)).map((r) => r.slug)).toEqual(["list-a"]);
    expect(await listSchools(owner, { status: "suspended", q: "list" }, t.db)).toEqual([]);
  });

  it("creates a school end to end, and its Administrator signs in through the invitation", async () => {
    const input = newSchool("Greenfield  Academy", "greenfield", "Ngozi.Eze@Greenfield.test");
    input.pupilFile = {
      fileName: "greenfield-pupils.xlsx",
      check: checkPupilFile([
        ["first_name", "last_name", "date_of_birth", "gender", "class", "arm", "guardian_name", "guardian_phone"],
        ["Amina", "Okafor", "14/03/2017", "Female", "Primary 4", "A", "Mrs Okafor", "0803 555 0142"],
      ]),
    };
    const added = await addSchool(owner, input, t.db);

    const [school] = await t.db.select().from(schools).where(eq(schools.id, added.schoolId));
    expect(school).toMatchObject({ name: "Greenfield Academy", slug: "greenfield", status: "onboarding" });
    const [profile] = await t.db.select().from(schoolProfiles).where(eq(schoolProfiles.schoolId, added.schoolId));
    expect(profile).toMatchObject({ shortName: "GFA", schoolType: "Primary and secondary", address: "Lagos" });
    const [licence] = await t.db.select().from(platformLicences).where(eq(platformLicences.schoolId, added.schoolId));
    expect(licence).toMatchObject({ kind: "one_time", yearOneEndsOn: "2099-01-14", licenceFee: 650000, maintenanceFee: 120000, pupilsExpected: 420 });

    // The insert trigger (edupilot_seed_school) gave it the standard groups.
    const keys = (await t.db.select({ key: groups.key }).from(groups).where(eq(groups.schoolId, added.schoolId))).map((g) => g.key);
    expect(keys).toEqual(expect.arrayContaining(["administrator", "director", "parent", "class_teacher"]));

    // The first Administrator: invited, in the Administrator group, a staff record, a working invitation.
    const [admin] = await t.db.select().from(users).where(eq(users.id, added.adminUserId));
    expect(admin).toMatchObject({ email: "ngozi.eze@greenfield.test", fullName: "Ngozi Eze", status: "invited" });
    const [membership] = await t.db.select({ key: groups.key }).from(userGroups).innerJoin(groups, eq(groups.id, userGroups.groupId)).where(eq(userGroups.userId, admin.id));
    expect(membership.key).toBe("administrator");
    const [staffRow] = await t.db.select().from(staff).where(eq(staff.userId, admin.id));
    expect(staffRow).toMatchObject({ category: "administration", position: "Administrator" });

    // The checked pupil file waits for the school, which can read only its own.
    const files = await withSchool(added.schoolId, (tx) => tx.select().from(onboardingFiles), t.db);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({ fileName: "greenfield-pupils.xlsx", rowsReady: 1, rowsToFix: 0 });
    const other = await createSchool(t.db, "other-school");
    expect(await withSchool(other.id, (tx) => tx.select().from(onboardingFiles), t.db)).toHaveLength(0);
    await expect(
      withSchool(other.id, (tx) => tx.insert(onboardingFiles).values({ schoolId: other.id, fileName: "x", csv: "", rowsReady: 0, rowsToFix: 0 }), t.db),
    ).rejects.toThrow();

    // Audited in the platform audit and in the school's own log.
    const platformRows = await t.db.select().from(platformAudit).where(eq(platformAudit.schoolId, added.schoolId));
    expect(platformRows.map((r) => r.action).sort()).toEqual(["school.added", "school.admin_invited"]);
    expect(platformRows[0].ownerId).toBe(owner.id);
    const schoolRows = await withSchool(added.schoolId, (tx) => tx.select().from(auditLog), t.db);
    expect(schoolRows.map((r) => r.action).sort()).toEqual(["auth.invitation_sent", "user.admin_created"]);

    // The invitation: set a password, the school becomes Active, the Administrator signs in.
    const accepted = await spendPasswordLink(t.db, { token: added.inviteToken, kind: "invitation", password: GOOD, confirm: GOOD }, null);
    expect(accepted.ok).toBe(true);
    const detail = await getSchool(owner, added.schoolId, t.db);
    expect(detail).toMatchObject({ status: "active", idPrefix: "GFA", counts: { staff: 1, staffInvited: 0, parents: 0 } });
    expect((await signInWithPassword(t.db, { identifier: added.username, password: GOOD }, null)).ok).toBe(true);
  });

  it("refuses a web address that is taken, and saves nothing", async () => {
    const before = (await t.db.select().from(schools)).length;
    await expect(addSchool(owner, newSchool("Greenfield Two", "greenfield", "bo@x.test"), t.db)).rejects.toThrow(/already uses/);
    expect((await t.db.select().from(schools)).length).toBe(before);
  });

  it("Support can view but not change anything", async () => {
    const support = await makeAndSignIn("Sade Support", "support@edupilot.test", "support");
    expect(support.role).toBe("support");
    const school = await createSchool(t.db, "support-test");
    expect(await getSchool(support, school.id, t.db)).not.toBeNull();
    await expect(addSchool(support, newSchool("Support School", "support-school", "a@b.test"), t.db)).rejects.toThrow(/Support/);
    await expect(setSchoolStatus(support, school.id, { status: "suspended", graceEndsOn: "", reason: "test" }, t.db)).rejects.toThrow(/Support/);
    await expect(saveFeatures(support, school.id, { ...ALL_ON, fees: false }, t.db)).rejects.toThrow(/Support/);
    await expect(resendAdminInvitation(support, school.id, t.db)).rejects.toThrow(/Support/);
    await expect(checkSchoolFile(support, [["school_name"]], t.db)).rejects.toThrow(/Support/);
    expect((await t.db.select().from(schools).where(eq(schools.id, school.id)))[0].status).toBe("active");
  });

  it("suspending blocks sign-in but the gate keeps recording; a reason is required and the Administrator is emailed", async () => {
    const school = await createSchool(t.db, "suspend-me");
    await createUser(t.db, school.id, { email: "head@suspend.test", groups: ["administrator"] });
    const teacher = await createUser(t.db, school.id, { email: "teacher@suspend.test", groups: ["class_teacher"] });
    const gate = await createUser(t.db, school.id, { email: "gate@suspend.test", groups: ["gate_staff"] });
    for (const u of [teacher, gate]) await t.db.insert(userPasswords).values({ userId: u.id, schoolId: school.id, hash: await hashPassword(GOOD) });
    const signIn = async (email: string) => signInWithPassword(t.db, { identifier: email, password: GOOD }, null);
    const teacherIn = await signIn("teacher@suspend.test");
    const gateIn = await signIn("gate@suspend.test");
    if (!teacherIn.ok || !gateIn.ok) throw new Error("sign-in failed");

    await expect(setSchoolStatus(owner, school.id, { status: "suspended", graceEndsOn: "", reason: "" }, t.db)).rejects.toThrow(/reason/);
    devOutbox().length = 0;
    await setSchoolStatus(owner, school.id, { status: "suspended", graceEndsOn: "", reason: "Licence unpaid" }, t.db);
    expect(devOutbox().map((m) => m.to)).toEqual(["head@suspend.test"]);
    expect(devOutbox()[0].text).toContain("Licence unpaid");

    expect((await signIn("teacher@suspend.test")).ok).toBe(false);
    expect((await signIn("gate@suspend.test")).ok).toBe(false);
    // Already signed in: the teacher keeps no permission, the gate phone keeps scanning.
    const teacherActor = await loadActor((await findSession(t.db, teacherIn.sessionToken))!, t.db);
    expect(teacherActor.school.status).toBe("suspended");
    expect(teacherActor.permissions.size).toBe(0);
    const gateActor = await loadActor((await findSession(t.db, gateIn.sessionToken))!, t.db);
    expect([...gateActor.permissions]).toEqual(["attendance.gate"]);

    // Grace period needs an end date; sign-in works during grace.
    await expect(setSchoolStatus(owner, school.id, { status: "grace", graceEndsOn: "", reason: "Renewal pending" }, t.db)).rejects.toThrow(/grace period ends/);
    await setSchoolStatus(owner, school.id, { status: "grace", graceEndsOn: "2099-02-14", reason: "Renewal pending" }, t.db);
    expect((await signIn("teacher@suspend.test")).ok).toBe(true);
    const graceActor = await loadActor((await findSession(t.db, teacherIn.sessionToken))!, t.db);
    expect(graceActor.school).toMatchObject({ status: "grace", graceEndsOn: "2099-02-14" });

    const changes = await t.db.select().from(platformAudit).where(and(eq(platformAudit.schoolId, school.id), eq(platformAudit.action, "school.status_changed")));
    expect(changes.map((c) => c.newValue)).toEqual(
      expect.arrayContaining([
        { status: "suspended", graceEndsOn: null, reason: "Licence unpaid" },
        { status: "grace", graceEndsOn: "2099-02-14", reason: "Renewal pending" },
      ]),
    );
  });

  it("making a suspended school Active returns a school nobody has signed in to to onboarding", async () => {
    const added = await addSchool(owner, newSchool("Hillcrest Academy", "hillcrest", "bo@hillcrest.test"), t.db);
    await setSchoolStatus(owner, added.schoolId, { status: "suspended", graceEndsOn: "", reason: "Check" }, t.db);
    expect(await findOpenLink(t.db, added.inviteToken, "invitation")).toBeNull();
    await expect(resendAdminInvitation(owner, added.schoolId, t.db)).rejects.toThrow(/suspended/);
    await setSchoolStatus(owner, added.schoolId, { status: "active", graceEndsOn: "", reason: "Paid" }, t.db);
    expect((await getSchool(owner, added.schoolId, t.db))?.status).toBe("onboarding");
    expect(await findOpenLink(t.db, added.inviteToken, "invitation")).not.toBeNull();
  });

  it("resending the invitation replaces the old link", async () => {
    const added = await addSchool(owner, newSchool("Palm Grove College", "palmgrove", "admin@palmgrove.test"), t.db);
    const resent = await resendAdminInvitation(owner, added.schoolId, t.db);
    expect(resent.email).toBe("admin@palmgrove.test");
    expect(await findOpenLink(t.db, added.inviteToken, "invitation")).toBeNull();
    expect(await findOpenLink(t.db, resent.token, "invitation")).not.toBeNull();
    await spendPasswordLink(t.db, { token: resent.token, kind: "invitation", password: GOOD, confirm: GOOD }, null);
    await expect(resendAdminInvitation(owner, added.schoolId, t.db)).rejects.toThrow(/already set a password/);
  });

  it("feature switches turn a module off in the school app", async () => {
    const school = await createSchool(t.db, "switches");
    const accountant = await createUser(t.db, school.id, { email: "acc@switches.test", groups: ["accountant", "gate_staff"] });
    const person = { sessionId: "s", userId: accountant.id, schoolId: school.id, fullName: "Acc", email: accountant.email, schoolName: "x" };
    expect((await loadActor(person, t.db)).permissions.has("fees.view")).toBe(true);

    expect(await saveFeatures(owner, school.id, { ...ALL_ON, payroll: true, fees: false, gate: false }, t.db)).toBe(3);
    const actor = await loadActor(person, t.db);
    expect(actor.permissions.has("fees.view")).toBe(false);
    expect(actor.permissions.has("attendance.gate")).toBe(false);
    expect(actor.school.features).toMatchObject({ fees: false, gate: false, payroll: true, parentPortal: true });
    expect(await saveFeatures(owner, school.id, { ...ALL_ON, payroll: true, fees: false, gate: false }, t.db)).toBe(0);
    const [entry] = await t.db.select().from(platformAudit).where(and(eq(platformAudit.schoolId, school.id), eq(platformAudit.action, "school.features_changed")));
    expect(entry.oldValue).toEqual({ fees: true, gate: true, payroll: false });
    expect(entry.newValue).toEqual({ fees: false, gate: false, payroll: true });
  });

  it("imports schools from a file, row by row", async () => {
    const table = [
      ["School name", "ID prefix", "Web address", "Level", "Administrator email"],
      ["Lakeview Primary", "LVP", "lakeview.edupilot.app", "primary", "head@lakeview.test"],
      ["Palm Grove Two", "PGT", "palmgrove2", "Secondary", "admin@palmgrove2.test"],
      ["Greenfield Primary", "GFP", "greenfield.edupilot.app", "Primary", "info@greenfield"],
      ["Lakeview Again", "LVA", "lakeview", "Primary", "x@lakeview.test"],
    ];
    const rows = await checkSchoolFile(owner, table, t.db);
    expect(rows.map((r) => r.problems)).toEqual([[], [], ["Duplicate web address", "Bad email"], ["Duplicate web address"]]);
    const result = await importSchools(owner, rows, t.db);
    expect(result).toEqual({ added: ["Lakeview Primary", "Palm Grove Two"], failed: [] });
    const [lakeview] = await t.db.select().from(schools).where(eq(schools.slug, "lakeview"));
    expect(lakeview.status).toBe("onboarding");
    expect(await t.db.select().from(platformLicences).where(eq(platformLicences.schoolId, lakeview.id))).toHaveLength(0);
  });

  it("a school account can never reach the console", async () => {
    const school = await createSchool(t.db, "school-admin");
    const user = await createUser(t.db, school.id, { email: "boss@school-admin.test", groups: ["administrator", "director"] });
    await t.db.insert(userPasswords).values({ userId: user.id, schoolId: school.id, hash: await hashPassword(GOOD) });
    const signedIn = await signInWithPassword(t.db, { identifier: "boss@school-admin.test", password: GOOD }, null);
    expect(signedIn.ok).toBe(true);
    const token = signedIn.ok ? signedIn.sessionToken : "x";
    expect(await findOwner(token, t.db)).toBeNull();
    expect(await findPendingOwner(token, t.db)).toBeNull();
    await expect(signInOwner({ email: "boss@school-admin.test", password: GOOD }, new Date(), t.db)).rejects.toThrow(InputError);
  });

  it("the school app's restricted role cannot read the platform tables", async () => {
    const school = await createSchool(t.db, "no-peeking");
    for (const table of [platformOwners, platformSessions, platformAudit, platformLicences]) {
      await expect(withSchool(school.id, (tx) => tx.select().from(table), t.db)).rejects.toThrow();
    }
  });
});

describe("every console page and action checks the owner on the server", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const files = (dir: string, names: string[]): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path, names) : names.includes(name) ? [path] : [];
    });

  it("signed-in pages, routes and the layout call requireOwner", () => {
    const found = files("src/app/console/(console)", ["page.tsx", "layout.tsx", "route.ts"]).filter((f) => !read(f).includes('redirect("/console/schools")'));
    expect(found.length).toBeGreaterThanOrEqual(9);
    for (const file of found) expect(read(file), file).toContain("await requireOwner()");
  });

  it("actions call requireOwner (or, for the two-step page, requirePendingOwner) first", () => {
    const source = read("src/features/platform/actions.ts");
    const actions = source.split("export async function ").slice(1);
    const open = ["consoleSignInAction", "consoleSetPasswordAction", "consoleSignOutAction"];
    const pending = ["consoleSecondStepAction", "consoleSetupTwoStepAction"];
    for (const body of actions) {
      const name = body.slice(0, body.indexOf("("));
      if (open.includes(name)) continue;
      const start = body.split("\n").slice(1, 3).join("\n");
      expect(start, name).toContain(pending.includes(name) ? "await requirePendingOwner()" : "await requireOwner()");
    }
  });

  it("every service that changes something starts with assertOwnerRole", () => {
    const source = read("src/features/platform/schools.ts") + read("src/features/platform/school-import.ts");
    for (const name of ["addSchool", "resendAdminInvitation", "setSchoolStatus", "saveFeatures", "checkSchoolFile", "importSchools"]) {
      const body = source.split(`export async function ${name}(`)[1];
      expect(body.split("\n").slice(1, 3).join("\n"), name).toContain("assertOwnerRole(owner)");
    }
  });
});
