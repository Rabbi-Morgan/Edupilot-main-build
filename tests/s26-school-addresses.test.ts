// S26 per-school web addresses (owner's choices, 2026-12-13): each school at <slug>.edu-pilot.net,
// the shared address finds the school and hands a sign-in on to it, console. and practice. on
// their own addresses, and the Owner can change an address (the old one forwards for 90 days).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { platformAudit, platformOldAddresses, schools, userPasswords } from "@/db/schema";
import { handoverUrl, parkSession, spendHandover } from "@/features/auth/handover";
import { hashPassword } from "@/features/auth/password";
import { findSession } from "@/features/auth/sessions";
import { signInWithPassword } from "@/features/auth/sign-in";
import { makeOwner, type Owner } from "@/features/platform/accounts";
import { assertSlugFree, changeSchoolAddress } from "@/features/platform/schools";
import { findSchools } from "@/features/school-address/find";
import { movedPath, originFor, routeRequest, safeNext, siteForHost } from "@/features/school-address/rules";
import { findSchoolHost } from "@/features/school-address/server";
import { InputError } from "@/lib/input-error";
import { createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const ROOT = "edu-pilot.net";
const APP = "https://app.edu-pilot.net";
const origins = {
  console: originFor({ kind: "console" }, APP, ROOT),
  practice: originFor({ kind: "practice" }, APP, ROOT),
  school: (slug: string) => originFor({ kind: "school", slug }, APP, ROOT),
};

describe("address rules (no database)", () => {
  it("reads the site from the host", () => {
    expect(siteForHost("wakefield.edu-pilot.net", ROOT)).toEqual({ kind: "school", slug: "wakefield" });
    expect(siteForHost("Wakefield.EDU-PILOT.net:443", ROOT)).toEqual({ kind: "school", slug: "wakefield" });
    expect(siteForHost("app.edu-pilot.net", ROOT)).toEqual({ kind: "app" });
    expect(siteForHost("console.edu-pilot.net", ROOT)).toEqual({ kind: "console" });
    expect(siteForHost("practice.edu-pilot.net", ROOT)).toEqual({ kind: "practice" });
    // The bare domain, www, reserved names, deeper names and other hosts are the shared address.
    for (const host of ["edu-pilot.net", "www.edu-pilot.net", "api.edu-pilot.net", "a.b.edu-pilot.net", "edupilot.vercel.app", "evil-edu-pilot.net"]) {
      expect(siteForHost(host, ROOT)).toEqual({ kind: "app" });
    }
    // Without ROOT_DOMAIN there is one site, as before S26.
    expect(siteForHost("wakefield.edu-pilot.net", undefined)).toEqual({ kind: "single" });
    // Development: http://wakefield.localhost:3000.
    expect(siteForHost("wakefield.localhost:3000", "localhost")).toEqual({ kind: "school", slug: "wakefield" });
  });

  it("builds each site's address from APP_URL", () => {
    expect(origins.school("wakefield")).toBe("https://wakefield.edu-pilot.net");
    expect(origins.console).toBe("https://console.edu-pilot.net");
    expect(originFor({ kind: "app" }, APP, ROOT)).toBe("https://app.edu-pilot.net");
    expect(originFor({ kind: "school", slug: "wakefield" }, "http://localhost:3000", "localhost")).toBe("http://wakefield.localhost:3000");
    expect(originFor({ kind: "school", slug: "wakefield" }, "http://localhost:3000", undefined)).toBe("http://localhost:3000");
  });

  it("sends each request to the right address", () => {
    const school = siteForHost("wakefield.edu-pilot.net", ROOT);
    const app = siteForHost("app.edu-pilot.net", ROOT);
    const consoleSite = siteForHost("console.edu-pilot.net", ROOT);
    const practice = siteForHost("practice.edu-pilot.net", ROOT);
    // A school's address serves the school app, and nothing of the console or Practice.
    expect(routeRequest(school, "/fees", origins)).toBeNull();
    expect(routeRequest(school, "/console/schools", origins)).toBe("https://console.edu-pilot.net/console/schools");
    expect(routeRequest(school, "/practice/enter?token=x", origins)).toBe("https://practice.edu-pilot.net/practice/enter?token=x");
    expect(routeRequest(school, "/apply/wakefield", origins)).toBeNull();
    expect(routeRequest(school, "/apply/greenfield", origins)).toBe("https://greenfield.edu-pilot.net/apply/greenfield");
    expect(routeRequest(school, "/find-school", origins)).toBe("/sign-in");
    // The shared address: Find your school first; old links still open.
    expect(routeRequest(app, "/", origins)).toBe("/find-school");
    expect(routeRequest(app, "/fees?tab=paid", origins)).toBe("/find-school?next=%2Ffees%3Ftab%3Dpaid");
    for (const path of ["/sign-in", "/invite?token=a", "/reset-password?token=a", "/r/abc", "/forgot-password", "/find-school?q=wake", "/health", "/jobs/tick"]) {
      expect(routeRequest(app, path, origins)).toBeNull();
    }
    expect(routeRequest(app, "/apply/wakefield", origins)).toBe("https://wakefield.edu-pilot.net/apply/wakefield");
    // The console and Practice serve only their own pages.
    expect(routeRequest(consoleSite, "/console/schools", origins)).toBeNull();
    expect(routeRequest(consoleSite, "/", origins)).toBe("/console");
    expect(routeRequest(consoleSite, "/fees", origins)).toBe("/console");
    expect(routeRequest(practice, "/practice/learn", origins)).toBeNull();
    expect(routeRequest(practice, "/sign-in", origins)).toBe("/practice");
    expect(routeRequest(practice, "/console", origins)).toBe("https://console.edu-pilot.net/console");
    // One address: nothing moves.
    expect(routeRequest({ kind: "single" }, "/console", origins)).toBeNull();
  });

  it("keeps 'next' on the same site and moves /apply/<old> to the new address", () => {
    expect(safeNext("/fees")).toBe("/fees");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(movedPath("/apply/oldname?x=1", "oldname", "newname")).toBe("/apply/newname?x=1");
    expect(movedPath("/apply/oldname-two", "oldname", "newname")).toBe("/apply/oldname-two");
    expect(movedPath("/fees", "oldname", "newname")).toBe("/fees");
  });
});

describe("school addresses with the database", { timeout: 300_000 }, () => {
  let t: TestDatabase;
  let owner: Owner;
  let support: Owner;
  const PASSWORD = "lantern-orchard-47";

  beforeAll(async () => {
    t = await createTestDatabase();
    const made = await makeOwner("Omobolaji Faruq", "owner@edupilot.test", t.db, new Date(), "owner");
    owner = { id: made.ownerId, fullName: "Omobolaji Faruq", email: "owner@edupilot.test", role: "owner" };
    const helper = await makeOwner("Tobi Support", "support@edupilot.test", t.db, new Date(), "support");
    support = { id: helper.ownerId, fullName: "Tobi Support", email: "support@edupilot.test", role: "support" };
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  async function personAt(slug: string, email: string) {
    const school = await createSchool(t.db, slug);
    const user = await createUser(t.db, school.id, { email, groups: ["administrator"], status: "active" });
    await t.db.insert(userPasswords).values({ userId: user.id, schoolId: school.id, hash: await hashPassword(PASSWORD) });
    return { school, user };
  }

  it("at a school's address only that school's people sign in", async () => {
    const a = await personAt("ashgrove", "head@ashgrove.test");
    const b = await createSchool(t.db, "birchwood");
    const here = await signInWithPassword(t.db, { identifier: "head@ashgrove.test", password: PASSWORD, schoolId: a.school.id }, null);
    expect(here.ok).toBe(true);
    const elsewhere = await signInWithPassword(t.db, { identifier: "head@ashgrove.test", password: PASSWORD, schoolId: b.id }, null);
    expect(elsewhere).toEqual({ ok: false, reason: "invalid" });
    // The session knows its school's address, so a cookie only counts there.
    if (!here.ok) throw new Error("signed in");
    expect((await findSession(t.db, here.sessionToken))?.schoolSlug).toBe("ashgrove");
  });

  it("hands a sign-in from the shared address to the school's own, once, and only there", async () => {
    const { school } = await personAt("cedarhill", "head@cedarhill.test");
    const other = await createSchool(t.db, "dunmore");
    const signedIn = await signInWithPassword(t.db, { identifier: "head@cedarhill.test", password: PASSWORD }, null);
    if (!signedIn.ok) throw new Error("signed in");

    const parked = await parkSession(t.db, signedIn.sessionToken);
    expect(parked?.slug).toBe("cedarhill");
    expect(handoverUrl(parked!, "/fees")).toContain("/handover?code=");
    // The shared address's cookie stops working at once.
    expect(await findSession(t.db, signedIn.sessionToken)).toBeNull();
    // Another school's address cannot use the code (row-level security), nor can a wrong code.
    expect(await spendHandover(other.id, parked!.code, t.db)).toBeNull();
    expect(await spendHandover(school.id, "not-the-code", t.db)).toBeNull();

    const token = await spendHandover(school.id, parked!.code, t.db);
    expect(token).toBeTruthy();
    const session = await findSession(t.db, token!);
    expect(session?.schoolId).toBe(school.id);
    // Once only.
    expect(await spendHandover(school.id, parked!.code, t.db)).toBeNull();

    // A code not used within 2 minutes is gone.
    const again = await signInWithPassword(t.db, { identifier: "head@cedarhill.test", password: PASSWORD }, null);
    if (!again.ok) throw new Error("signed in");
    const late = await parkSession(t.db, again.sessionToken);
    expect(await spendHandover(school.id, late!.code, t.db, new Date(Date.now() + 3 * 60_000))).toBeNull();
  });

  it("finds a school by name at the shared address", async () => {
    await createSchool(t.db, "elmfield");
    expect((await findSchools("school elm", t.db)).map((s) => s.slug)).toEqual(["elmfield"]);
    expect(await findSchools("e", t.db)).toEqual([]);
    expect(await findSchools("%", t.db)).toEqual([]);
  });

  it("the Owner changes an address; the old one forwards for 90 days and nobody else can take it", async () => {
    const school = await createSchool(t.db, "fernlea");
    await createUser(t.db, school.id, { email: "head@fernlea.test", groups: ["administrator"], status: "active" });
    const other = await createSchool(t.db, "glenview");

    await expect(changeSchoolAddress(support, school.id, "fernlea-academy", t.db)).rejects.toThrow();
    await expect(changeSchoolAddress(owner, school.id, "glenview", t.db)).rejects.toThrow(InputError);
    await expect(changeSchoolAddress(owner, school.id, "console", t.db)).rejects.toThrow(InputError);
    await expect(changeSchoolAddress(owner, school.id, "fernlea", t.db)).rejects.toThrow(InputError);

    const now = new Date("2027-01-10T09:00:00Z");
    expect(await changeSchoolAddress(owner, school.id, "Fernlea-Academy", t.db, now)).toBe("fernlea-academy");
    expect(await findSchoolHost("fernlea-academy", t.db, now)).toMatchObject({ kind: "school", school: { id: school.id } });
    expect(await findSchoolHost("fernlea", t.db, now)).toEqual({ kind: "moved", to: "fernlea-academy" });
    expect(await findSchoolHost("fernlea", t.db, new Date("2027-04-11T09:00:00Z"))).toEqual({ kind: "unknown" });
    expect(await findSchoolHost("nowhere", t.db, now)).toEqual({ kind: "unknown" });

    // Held for fernlea: another school cannot take it, the Add school check refuses it too.
    await expect(changeSchoolAddress(owner, other.id, "fernlea", t.db, now)).rejects.toThrow(/forwards to another school/);
    await expect(assertSlugFree("fernlea", t.db)).rejects.toThrow(InputError);
    // The school itself may take its old address back.
    expect(await changeSchoolAddress(owner, school.id, "fernlea", t.db, now)).toBe("fernlea");
    const held = await t.db.select().from(platformOldAddresses).where(eq(platformOldAddresses.schoolId, school.id));
    expect(held.map((h) => h.slug)).toEqual(["fernlea-academy"]);
    const [row] = await t.db.select({ slug: schools.slug }).from(schools).where(eq(schools.id, school.id));
    expect(row.slug).toBe("fernlea");

    const audit = await t.db.select().from(platformAudit).where(eq(platformAudit.action, "school.address_changed"));
    expect(audit.map((a) => a.oldValue)).toEqual(expect.arrayContaining([{ slug: "fernlea" }, { slug: "fernlea-academy" }]));
  });
});
