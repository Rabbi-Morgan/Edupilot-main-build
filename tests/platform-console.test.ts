// Platform Console (docs/PLATFORM-CONSOLE.md): owner accounts kept apart from school accounts,
// the owner can list schools and add one (standard groups from the insert trigger, first
// Administrator invited, everything audited), suspending a school stops its sign-in, and a
// school account can never reach the console.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditLog, groups, platformAudit, platformOwners, platformSessions, schools, userGroups, users } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { findOpenLink, spendPasswordLink } from "@/features/auth/account-links";
import { hashPassword } from "@/features/auth/password";
import { findSession } from "@/features/auth/sessions";
import { signInWithPassword } from "@/features/auth/sign-in";
import { userPasswords } from "@/db/schema";
import { findOwner, LOCK_MINUTES, makeOwner, MAX_FAILED, passwordLinkOpen, setOwnerPassword, signInOwner, type Owner } from "@/features/platform/accounts";
import { tickState } from "@/features/platform/operations";
import { addSchool, getSchool, listSchools, schoolTotals, setSchoolStatus, slugFromName, slugProblem } from "@/features/platform/schools";
import { InputError } from "@/lib/input-error";
import { createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const GOOD = "lantern-orchard-47";

describe("rules (no database)", () => {
  it("suggests and checks web addresses", () => {
    expect(slugFromName("Greenfield Academy, Lekki!")).toBe("greenfield-academy-lekki");
    expect(slugProblem("greenfield")).toBeNull();
    expect(slugProblem("Greenfield")).not.toBeNull();
    expect(slugProblem("ab")).not.toBeNull();
    expect(slugProblem("-green")).not.toBeNull();
    expect(slugProblem("console")).toContain("kept for Edupilot");
  });

  it("tells a stopped message tick in production, and not in development", () => {
    const now = new Date("2026-12-13T10:00:00Z");
    expect(tickState(new Date("2026-12-13T09:58:00Z"), now, true)).toBe("ok");
    expect(tickState(new Date("2026-12-13T09:30:00Z"), now, true)).toBe("delayed");
    expect(tickState(null, now, true)).toBe("down");
    expect(tickState(null, now, false)).toBe("off");
  });
});

describe("Platform Console (database)", () => {
  let t: TestDatabase;
  let owner: Owner;

  beforeAll(async () => {
    t = await createTestDatabase();
    const made = await makeOwner("Omobolaji Faruq", "Owner@Edupilot.test", t.db);
    expect(await passwordLinkOpen(made.token, new Date(), t.db)).toBe(true);
    const token = await setOwnerPassword(made.token, GOOD, GOOD, new Date(), t.db);
    const found = await findOwner(token, t.db);
    expect(found).toMatchObject({ fullName: "Omobolaji Faruq", email: "owner@edupilot.test" });
    owner = found!;
  });

  afterAll(async () => {
    await t?.drop();
  });

  it("the owner's password link works once", async () => {
    const made = await makeOwner("Omobolaji Faruq", "owner@edupilot.test", t.db);
    await setOwnerPassword(made.token, GOOD, GOOD, new Date(), t.db);
    expect(await passwordLinkOpen(made.token, new Date(), t.db)).toBe(false);
    await expect(setOwnerPassword(made.token, GOOD, GOOD, new Date(), t.db)).rejects.toThrow(InputError);
    // Weak or mismatched passwords are refused without using the link up.
    const again = await makeOwner("Omobolaji Faruq", "owner@edupilot.test", t.db);
    await expect(setOwnerPassword(again.token, "password1234", "password1234", new Date(), t.db)).rejects.toThrow(InputError);
    await expect(setOwnerPassword(again.token, GOOD, GOOD + "x", new Date(), t.db)).rejects.toThrow(InputError);
    expect(await passwordLinkOpen(again.token, new Date(), t.db)).toBe(true);
  });

  it("signs the owner in with email and password, and locks after too many wrong ones", async () => {
    const token = await signInOwner({ email: "OWNER@edupilot.test", password: GOOD }, new Date(), t.db);
    expect((await findOwner(token, t.db))?.id).toBe(owner.id);
    await expect(signInOwner({ email: "nobody@edupilot.test", password: GOOD }, new Date(), t.db)).rejects.toThrow(InputError);

    await makeOwner("Second Owner", "second@edupilot.test", t.db).then((m) => setOwnerPassword(m.token, GOOD, GOOD, new Date(), t.db));
    const now = new Date();
    for (let i = 0; i < MAX_FAILED; i++) {
      await expect(signInOwner({ email: "second@edupilot.test", password: "wrong-password-here" }, now, t.db)).rejects.toThrow(InputError);
    }
    await expect(signInOwner({ email: "second@edupilot.test", password: GOOD }, now, t.db)).rejects.toThrow(/Too many wrong passwords/);
    const later = new Date(now.getTime() + (LOCK_MINUTES + 1) * 60_000);
    await expect(signInOwner({ email: "second@edupilot.test", password: GOOD }, later, t.db)).resolves.toBeTypeOf("string");
    const actions = (await t.db.select({ action: platformAudit.action }).from(platformAudit)).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["owner.password_set", "owner.signed_in", "owner.locked"]));
  });

  it("lists every school with its pupil count", async () => {
    const a = await createSchool(t.db, "list-a");
    await createSchool(t.db, "list-b");
    await createUser(t.db, a.id, { email: "head@list-a.test", groups: ["administrator"] });
    const rows = await listSchools(owner, t.db);
    expect(rows.map((r) => r.slug)).toEqual(expect.arrayContaining(["list-a", "list-b"]));
    const rowA = rows.find((r) => r.slug === "list-a")!;
    expect(rowA).toMatchObject({ status: "active", pupils: 0, activeAdmins: 1 });
    expect(schoolTotals(rows).active).toBeGreaterThanOrEqual(2);
  });

  it("adds a school with its standard groups and invites its first Administrator", async () => {
    const added = await addSchool(owner, { name: "Greenfield  Academy", slug: "greenfield", adminName: "Ada Okafor", adminEmail: "Ada@Greenfield.test" }, t.db);

    const [school] = await t.db.select().from(schools).where(eq(schools.id, added.schoolId));
    expect(school).toMatchObject({ name: "Greenfield Academy", slug: "greenfield", status: "onboarding" });

    // The insert trigger (edupilot_seed_school) gave it the standard groups.
    const keys = (await t.db.select({ key: groups.key }).from(groups).where(eq(groups.schoolId, added.schoolId))).map((g) => g.key);
    expect(keys).toEqual(expect.arrayContaining(["administrator", "director", "parent", "class_teacher"]));

    // The first Administrator: invited, in the Administrator group, with a working invitation.
    const [admin] = await t.db.select().from(users).where(eq(users.id, added.adminUserId));
    expect(admin).toMatchObject({ email: "ada@greenfield.test", status: "invited", schoolId: added.schoolId });
    const [membership] = await t.db
      .select({ key: groups.key })
      .from(userGroups)
      .innerJoin(groups, eq(groups.id, userGroups.groupId))
      .where(eq(userGroups.userId, admin.id));
    expect(membership.key).toBe("administrator");
    expect(await findOpenLink(t.db, added.inviteToken, "invitation")).toMatchObject({ userId: admin.id, schoolName: "Greenfield Academy" });

    // Audited twice: in the platform audit and in the school's own log.
    const platformRows = await t.db.select().from(platformAudit).where(eq(platformAudit.schoolId, added.schoolId));
    expect(platformRows.map((r) => r.action).sort()).toEqual(["school.added", "school.admin_invited"]);
    expect(platformRows[0].ownerId).toBe(owner.id);
    const schoolRows = await withSchool(added.schoolId, (tx) => tx.select().from(auditLog), t.db);
    expect(schoolRows.map((r) => r.action).sort()).toEqual(["auth.invitation_sent", "user.admin_created"]);

    // Accepting the invitation makes the school active.
    const accepted = await spendPasswordLink(t.db, { token: added.inviteToken, kind: "invitation", password: GOOD, confirm: GOOD }, null);
    expect(accepted.ok).toBe(true);
    expect((await getSchool(owner, added.schoolId, t.db))?.status).toBe("active");
  });

  it("refuses a web address that is taken, and saves nothing", async () => {
    const before = (await t.db.select().from(schools)).length;
    await expect(addSchool(owner, { name: "Greenfield Two", slug: "greenfield", adminName: "Bo Ade", adminEmail: "bo@x.test" }, t.db)).rejects.toThrow(/already uses/);
    await expect(addSchool(owner, { name: "Bad", slug: "Bad Slug", adminName: "Bo Ade", adminEmail: "bo@x.test" }, t.db)).rejects.toThrow(InputError);
    await expect(addSchool(owner, { name: "No Admin", slug: "no-admin", adminName: "Bo Ade", adminEmail: "not-an-email" }, t.db)).rejects.toThrow(InputError);
    expect((await t.db.select().from(schools)).length).toBe(before);
  });

  it("a suspended school cannot sign in, and its signed-in people are signed out", async () => {
    const school = await createSchool(t.db, "suspend-me");
    const user = await createUser(t.db, school.id, { email: "teacher@suspend.test", groups: ["class_teacher"] });
    await t.db.insert(userPasswords).values({ userId: user.id, schoolId: school.id, hash: await hashPassword(GOOD) });
    const signedIn = await signInWithPassword(t.db, { identifier: "teacher@suspend.test", password: GOOD }, null);
    expect(signedIn.ok).toBe(true);
    const sessionToken = signedIn.ok ? signedIn.sessionToken : "";
    expect(await findSession(t.db, sessionToken)).not.toBeNull();

    await setSchoolStatus(owner, school.id, "suspended", t.db);
    expect((await signInWithPassword(t.db, { identifier: "teacher@suspend.test", password: GOOD }, null)).ok).toBe(false);
    expect(await findSession(t.db, sessionToken)).toBeNull();

    await setSchoolStatus(owner, school.id, "active", t.db);
    expect((await signInWithPassword(t.db, { identifier: "teacher@suspend.test", password: GOOD }, null)).ok).toBe(true);
    const changes = await t.db.select().from(platformAudit).where(and(eq(platformAudit.schoolId, school.id), eq(platformAudit.action, "school.status_changed")));
    expect(changes.map((c) => c.newValue)).toEqual(expect.arrayContaining([{ status: "suspended" }, { status: "active" }]));
  });

  it("lifting a suspension returns a school nobody has signed in to yet to onboarding", async () => {
    const added = await addSchool(owner, { name: "Hillcrest Academy", slug: "hillcrest", adminName: "Bo Ade", adminEmail: "bo@hillcrest.test" }, t.db);
    await setSchoolStatus(owner, added.schoolId, "suspended", t.db);
    // No links work while suspended.
    expect(await findOpenLink(t.db, added.inviteToken, "invitation")).toBeNull();
    await setSchoolStatus(owner, added.schoolId, "active", t.db);
    expect((await getSchool(owner, added.schoolId, t.db))?.status).toBe("onboarding");
    expect(await findOpenLink(t.db, added.inviteToken, "invitation")).not.toBeNull();
  });

  it("a school account can never reach the console", async () => {
    // Even an Administrator with every permission: their session is not an owner session.
    const school = await createSchool(t.db, "school-admin");
    const user = await createUser(t.db, school.id, { email: "boss@school-admin.test", groups: ["administrator", "director"] });
    await t.db.insert(userPasswords).values({ userId: user.id, schoolId: school.id, hash: await hashPassword(GOOD) });
    const signedIn = await signInWithPassword(t.db, { identifier: "boss@school-admin.test", password: GOOD }, null);
    expect(signedIn.ok).toBe(true);
    expect(await findOwner(signedIn.ok ? signedIn.sessionToken : "x", t.db)).toBeNull();
    // A school password does not open the console either.
    await expect(signInOwner({ email: "boss@school-admin.test", password: GOOD }, new Date(), t.db)).rejects.toThrow(InputError);
  });

  it("the school app's restricted role cannot read the platform tables", async () => {
    const school = await createSchool(t.db, "no-peeking");
    await expect(withSchool(school.id, (tx) => tx.select().from(platformOwners), t.db)).rejects.toThrow();
    await expect(withSchool(school.id, (tx) => tx.select().from(platformSessions), t.db)).rejects.toThrow();
    await expect(withSchool(school.id, (tx) => tx.select().from(platformAudit), t.db)).rejects.toThrow();
  });
});

describe("every console page and action checks the owner on the server", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const pages = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? pages(path) : name === "page.tsx" || name === "layout.tsx" ? [path] : [];
    });

  it("signed-in pages and the layout call requireOwner", () => {
    const files = pages("src/app/console/(console)").filter((f) => !read(f).includes('redirect("/console/schools")'));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) expect(read(file), file).toContain("await requireOwner()");
  });

  it("actions other than sign-in call requireOwner first", () => {
    const source = read("src/features/platform/actions.ts");
    const actions = source.split("export async function ").slice(1);
    const open = ["consoleSignInAction", "consoleSetPasswordAction", "consoleSignOutAction"];
    for (const body of actions) {
      const name = body.slice(0, body.indexOf("("));
      if (open.includes(name)) continue;
      expect(body.split("\n").slice(1, 3).join("\n"), name).toContain("await requireOwner()");
    }
  });
});
