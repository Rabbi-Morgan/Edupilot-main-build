// Load test for one very large school: 12,000 pupils and 5,000 staff accounts (owner's question,
// December 2026), plus a parent account for each pupil's guardian (about 17,000 accounts in all).
// Opt-in like load-6x.test.ts: runs only with LOAD_TEST=1 (`npm run test:load`, and the
// "Load test" GitHub workflow).
//
// It measures what grows with the size of one school:
//   Lists         Users, Groups, Staff and Pupils pages' data under 2 s at the 95th percentile
//   Dashboards    home dashboards, attendance monitor, a score sheet under 2 s
//   Gate          2,000 morning arrivals, 8 phones at once, each scan under 1 s
//   One-click     pupil import (2,000 rows a file), parent accounts for every guardian, issuing
//   jobs          every pupil's invoice: each must finish inside the server's 300 s time limit
//   Invitations   the click only queues (under 10 s); one background batch of 200 under 120 s
//   Result day    12,000 report cards in under 10 minutes
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { attendanceMarks, classApprovals, classArms, groups, pupilSubjects, pupils, staff, subjectResults, subjects, termSchemes, terms, userGroups, users } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { attendanceDay } from "@/features/attendance/overview";
import { lookupGateCode, recordGateScan } from "@/features/attendance/gate";
import { getHome } from "@/features/dashboard/home";
import { getFeesOverview, issueInvoices } from "@/features/fees/invoices";
import { saveFeeItem } from "@/features/fees/items";
import type { Actor } from "@/features/permissions/actor";
import { makeProposal } from "@/features/promotion/proposal";
import { runImport, MAX_IMPORT_ROWS } from "@/features/pupils/import";
import { listPupils } from "@/features/pupils/pupils";
import { getClassCards } from "@/features/reports/cards";
import { listApprovals } from "@/features/results/approval";
import { getSheet, listMySheets } from "@/features/results/sheets";
import { addSubject, createClass } from "@/features/setup/classes";
import { createSession, openTerm } from "@/features/setup/terms";
import { listStaff } from "@/features/staff/service";
import { addGuardianAccounts, INVITE_BATCH, inviteAllWaiting, listGroups, listUsers, sendQueuedInvitations } from "@/features/users/service";
import { toCsv } from "@/lib/csv";
import { actorFor, createSchool, createUser } from "../helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "../helpers/test-database";
import { loadReport, loadTestWanted, pct, pool, timed } from "./measure";

const PUPILS = 12_000;
const STAFF = 5_000;
// 12 classes of 20 arms: 240 arms of 50 pupils.
const CLASSES = Array.from({ length: 12 }, (_, i) => `Year ${i + 1}`);
const ARMS = "ABCDEFGHIJKLMNOPQRST".split("");
const SUBJECTS = ["Mathematics", "English", "Basic Science", "Social Studies", "Civic Education", "Computer Studies", "CRS", "Yoruba", "French", "Creative Arts"];
const NOW = new Date("2026-11-10T08:00:00+01:00");
const DAY = "2026-11-10";
// The server's time limit for one request (Vercel's maximum).
const REQUEST_LIMIT_MS = 300_000;

const report = loadReport("Load test: one school of 12,000 pupils and 5,000 staff");
const record = report.record;

describe.skipIf(!loadTestWanted)("load: one school of 12,000 pupils and 5,000 staff", () => {
  let t: TestDatabase;
  let school: string;
  let admin: Actor;
  let director: Actor;
  let gate: Actor;
  let termId: string;
  let numbers: string[] = [];
  const importTimes: number[] = [];

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "large")).id;
    admin = await actorFor(t.db, await createUser(t.db, school, { email: "admin@large.test", groups: ["administrator"] }));
    director = await actorFor(t.db, await createUser(t.db, school, { email: "head@large.test", groups: ["director"] }));
    gate = await actorFor(t.db, await createUser(t.db, school, { email: "gate@large.test", groups: ["gate_staff"] }));

    // 5,000 staff accounts (waiting for their invitation) and their staff records, in bulk.
    const teacherGroups = await t.db.select({ id: groups.id, key: groups.key }).from(groups).where(eq(groups.schoolId, school));
    const groupOf = (key: string) => teacherGroups.find((g) => g.key === key)!.id;
    for (let i = 0; i < STAFF; i += 1000) {
      const made = await t.db
        .insert(users)
        .values(Array.from({ length: Math.min(1000, STAFF - i) }, (_, j) => ({ schoolId: school, email: `staff${i + j}@large.test`, username: `staff${i + j}`, fullName: `Staff Member ${String(i + j).padStart(4, "0")}`, status: "invited" as const })))
        .returning({ id: users.id, fullName: users.fullName });
      await t.db.insert(userGroups).values(made.map((u, j) => ({ schoolId: school, userId: u.id, groupId: groupOf((i + j) % 3 ? "subject_teacher" : "class_teacher") })));
      await t.db.insert(staff).values(made.map((u, j) => ({ schoolId: school, staffNumber: `LD-S-${i}-${j}`, fullName: u.fullName, category: (i + j) % 10 ? ("teaching" as const) : ("administration" as const), position: "Teacher", userId: u.id })));
    }

    await createSession(admin, { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] }, t.db);
    const [term] = await withSchool(school, (tx) => tx.select().from(terms).where(eq(terms.number, 1)), t.db);
    termId = term.id;
    await openTerm(admin, term.id, t.db);
    for (const name of SUBJECTS) await addSubject(admin, { name, level: "primary" }, t.db);
    for (const name of CLASSES) await createClass(admin, { name, level: "primary", arms: ARMS }, t.db);
    await withSchool(school, (tx) => tx.insert(termSchemes).values({ schoolId: school, termId, level: "primary", components: [{ key: "exam", name: "Exam", max: 100 }], bands: [], passMark: 40 }), t.db);

    // 12,000 pupils through the real import, in files of 2,000 (the import's limit), each with a
    // guardian who has an email (so each gets a parent account).
    const header = ["admission_number", "first_name", "last_name", "date_of_birth", "gender", "class", "arm", "admission_date", "home_address", "guardian_name", "guardian_relationship", "guardian_phone", "guardian_email", "guardian2_name", "guardian2_relationship", "guardian2_phone", "guardian2_email"];
    for (let start = 0; start < PUPILS; start += MAX_IMPORT_ROWS) {
      const rows = Array.from({ length: Math.min(MAX_IMPORT_ROWS, PUPILS - start) }, (_, k) => {
        const i = start + k;
        return ["", `Pupil${i}`, "Large", "14/03/2016", i % 2 ? "Male" : "Female", CLASSES[i % CLASSES.length], ARMS[Math.floor(i / CLASSES.length) % ARMS.length], "12/09/2022", "", `Parent ${i}`, "Mother", `0803${String(1_000_000 + i).padStart(7, "0")}`, `parent${i}@large.test`, "", "", "", ""];
      });
      const { ms, value } = await timed(() => runImport(admin, toCsv([header, ...rows]), `large-${start}.csv`, t.db));
      expect(value.imported).toBe(rows.length);
      importTimes.push(ms);
    }

    // First term results for every subject (120,000), approved for every class.
    await withSchool(
      school,
      async (tx) => {
        const kids = await tx.select({ id: pupils.id, armId: pupils.classArmId }).from(pupils);
        const links = await tx.select().from(pupilSubjects);
        const armOf = new Map(kids.map((k) => [k.id, k.armId!]));
        const values = links.map((l, i) => ({ schoolId: school, termId, pupilId: l.pupilId, subjectId: l.subjectId, classArmId: armOf.get(l.pupilId)!, marks: { exam: 35 + ((i * 7) % 60) } }));
        for (let i = 0; i < values.length; i += 2000) await tx.insert(subjectResults).values(values.slice(i, i + 2000));
        const arms = await tx.select({ id: classArms.id }).from(classArms);
        await tx.insert(classApprovals).values(arms.map((a) => ({ schoolId: school, termId, classArmId: a.id })));
      },
      t.db,
    );
    numbers = (await withSchool(school, (tx) => tx.select({ n: pupils.admissionNumber }).from(pupils), t.db)).map((p) => p.n);
  }, 3_600_000);

  afterAll(async () => {
    report.print();
    await t?.drop();
  });

  it("imports 2,000 pupils per file inside the time limit", () => {
    const slowest = Math.max(...importTimes);
    record("Pupil import, slowest file of 2,000 (6 files)", `${(slowest / 1000).toFixed(1)} s`, "300 s", slowest < REQUEST_LIMIT_MS);
    expect(slowest).toBeLessThan(REQUEST_LIMIT_MS);
  });

  it("makes 12,000 parent accounts in one click inside the time limit", async () => {
    const { ms, value } = await timed(() => addGuardianAccounts(admin, t.db));
    expect(value.created).toBe(PUPILS);
    record("Parent accounts for 12,000 guardians (one click)", `${(ms / 1000).toFixed(1)} s`, "300 s", ms < REQUEST_LIMIT_MS);
    expect(ms).toBeLessThan(REQUEST_LIMIT_MS);
  }, 900_000);

  it("queues 17,000 invitations in one click and sends a batch in the background", async () => {
    const click = await timed(() => inviteAllWaiting(admin, t.db));
    expect(click.value.queued).toBe(PUPILS + STAFF);
    record("Invite everyone waiting, 17,000 people (the click)", `${(click.ms / 1000).toFixed(1)} s`, "10 s", click.ms < 10_000);
    expect(click.ms).toBeLessThan(10_000);

    // In development the email goes to the dev inbox, so this is the app's own share of the work;
    // the email provider adds its own time per message in production.
    const batch = await timed(() => sendQueuedInvitations(school, NOW, t.db));
    expect(batch.value.sent).toBe(INVITE_BATCH);
    const runs = Math.ceil(click.value.queued / INVITE_BATCH);
    record(
      `Background invitations, one batch of ${INVITE_BATCH}`,
      `${(batch.ms / 1000).toFixed(1)} s (all 17,000: ${runs} runs, about ${Math.round((runs * 5) / 60)} hours)`,
      "120 s per batch",
      batch.ms < 120_000,
    );
    expect(batch.ms).toBeLessThan(120_000);
  }, 900_000);

  it("keeps the people lists under 2 seconds with 17,000 accounts", async () => {
    const last = (await listUsers(admin, {}, t.db)).pageCount;
    const loads: [string, () => Promise<unknown>][] = [
      ["Users, first page", () => listUsers(admin, {}, t.db)],
      ["Users, last page", () => listUsers(admin, { page: last }, t.db)],
      ["Users, search", () => listUsers(admin, { search: "Staff Member 12" }, t.db)],
      ["Users, Parent group", () => listUsers(admin, { groupKey: "parent", page: 3 }, t.db)],
      ["Groups", () => listGroups(admin, t.db)],
      ["Staff, first page", () => listStaff(admin, {}, t.db)],
      ["Staff, search", () => listStaff(admin, { search: "Member 49" }, t.db)],
      ["Pupils, first page", () => listPupils(admin, {}, t.db)],
      ["Pupils, search", () => listPupils(admin, { search: "Pupil119" }, t.db)],
    ];
    const slow: string[] = [];
    for (const [name, load] of loads) {
      const times = await pool(Array.from({ length: 12 }, () => () => timed(load).then((r) => r.ms)), 4);
      const p95 = pct(times, 95);
      record(`${name}, 95th percentile (12 loads, 4 at once)`, `${Math.round(p95)} ms`, "2,000 ms", p95 < 2000);
      if (p95 >= 2000) slow.push(name);
    }
    expect(slow).toEqual([]);
  }, 900_000);

  it("scans 2,000 morning arrivals at the gate, 8 phones at once, each under 1 second", async () => {
    const tasks = numbers.slice(0, 2000).map((code) => async () => {
      const { ms } = await timed(async () => {
        const family = await lookupGateCode(gate, code, NOW, t.db);
        await recordGateScan(gate, { direction: "in", pupilIds: family.children.map((c) => c.id) }, NOW, t.db);
      });
      return ms;
    });
    const times = await pool(tasks, 8);
    // The rest of the morning, written directly: everyone else arrives except 600 (5% absent),
    // so the dashboards below see a normal school day.
    await withSchool(
      school,
      async (tx) => {
        const seen = new Set((await tx.select({ id: attendanceMarks.pupilId }).from(attendanceMarks).where(eq(attendanceMarks.day, DAY))).map((r) => r.id));
        const kids = (await tx.select({ id: pupils.id, armId: pupils.classArmId }).from(pupils)).filter((k) => !seen.has(k.id)).slice(600);
        for (let i = 0; i < kids.length; i += 2000) {
          await tx.insert(attendanceMarks).values(kids.slice(i, i + 2000).map((k) => ({ schoolId: school, pupilId: k.id, day: DAY, classArmId: k.armId, morning: true, afternoon: true, arrivedAt: NOW })));
        }
      },
      t.db,
    );
    const p95 = pct(times, 95);
    record("Gate scan, 95th percentile (2,000 scans, 8 at once)", `${Math.round(p95)} ms (median ${Math.round(pct(times, 50))} ms)`, "1,000 ms", p95 < 1000);
    expect(p95).toBeLessThan(1000);
  }, 900_000);

  it("keeps the dashboards, attendance monitor and a score sheet under 2 seconds", async () => {
    const [arm] = await withSchool(school, (tx) => tx.select({ id: classArms.id }).from(classArms).limit(1), t.db);
    const [maths] = await withSchool(school, (tx) => tx.select({ id: subjects.id }).from(subjects).where(eq(subjects.name, "Mathematics")), t.db);
    const loads: [string, () => Promise<unknown>][] = [
      ["Home dashboard (Director)", () => getHome(director, NOW, t.db)],
      ["Home dashboard (Administrator)", () => getHome(admin, NOW, t.db)],
      ["Attendance monitor, today", () => attendanceDay(director, null, NOW, t.db)],
      ["Results approval list, 240 classes", () => listApprovals(director, t.db)],
      ["Score entry list (Administrator), 2,400 sheets", () => listMySheets(admin, t.db)],
      ["Score sheet, one class and subject", () => getSheet(admin, arm.id, maths.id, t.db)],
    ];
    // Every page is measured before any check fails, so one slow page never hides another.
    const slow: string[] = [];
    for (const [name, load] of loads) {
      const times = await pool(Array.from({ length: 12 }, () => () => timed(load).then((r) => r.ms)), 4);
      const p95 = pct(times, 95);
      record(`${name}, 95th percentile (12 loads, 4 at once)`, `${Math.round(p95)} ms`, "2,000 ms", p95 < 2000);
      if (p95 >= 2000) slow.push(name);
    }
    expect(slow).toEqual([]);
  }, 900_000);

  it("builds all 12,000 report cards in under 10 minutes", async () => {
    const arms = await withSchool(school, (tx) => tx.select({ id: classArms.id }).from(classArms), t.db);
    const one = await timed(() => getClassCards(director, { armId: arms[0].id }, t.db));
    record("Report cards, one class of 50", `${(one.ms / 1000).toFixed(1)} s`, "300 s", one.ms < REQUEST_LIMIT_MS);
    const { ms, value } = await timed(async () => {
      const counts = await pool(arms.map((a) => () => getClassCards(director, { armId: a.id }, t.db).then((c) => c.cards.length)), 4);
      return counts.reduce((sum, n) => sum + n, 0);
    });
    expect(value).toBe(PUPILS);
    record("Report cards, all 12,000 (240 classes, 4 at once)", `${(ms / 1000).toFixed(1)} s`, "600 s", ms < 600_000);
    expect(ms).toBeLessThan(600_000);
  }, 1_200_000);

  it("issues 12,000 invoices in one click and keeps the fees overview and Director's home under 2 seconds", async () => {
    await saveFeeItem(director, null, { name: "School fees", category: "Tuition", amount: "185000", blocksAccess: true, appliesTo: "levels", levels: ["primary"], classIds: [], pupilIds: "", schedule: "term", allowInstalments: false, status: "active" }, t.db);
    const issue = await timed(() => issueInvoices(director, termId, NOW, t.db));
    record("Issue invoices for 12,000 pupils (one click)", `${(issue.ms / 1000).toFixed(1)} s`, "300 s", issue.ms < REQUEST_LIMIT_MS);
    expect(issue.ms).toBeLessThan(REQUEST_LIMIT_MS);
    const times = await pool(Array.from({ length: 12 }, () => () => timed(() => getFeesOverview(director, termId, NOW, t.db)).then((r) => r.ms)), 4);
    const p95 = pct(times, 95);
    record("Fees overview, 95th percentile (12 loads, 4 at once)", `${Math.round(p95)} ms`, "2,000 ms", p95 < 2000);
    // With 12,000 invoices the Director's home adds the fee tiles.
    const home = pct(await pool(Array.from({ length: 12 }, () => () => timed(() => getHome(director, NOW, t.db)).then((r) => r.ms)), 4), 95);
    record("Home dashboard (Director) with 12,000 invoices, 95th percentile", `${Math.round(home)} ms`, "2,000 ms", home < 2000);
    expect(p95).toBeLessThan(2000);
    expect(home).toBeLessThan(2000);
  }, 900_000);

  it("makes the promotion proposal for 12,000 pupils inside the time limit", async () => {
    const { ms } = await timed(() => makeProposal(director, t.db));
    record("Promotion proposal, 12,000 pupils (one click)", `${(ms / 1000).toFixed(1)} s`, "300 s", ms < REQUEST_LIMIT_MS);
    expect(ms).toBeLessThan(REQUEST_LIMIT_MS);
  }, 900_000);
});
