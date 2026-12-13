// Load test: 100 schools at their exam-week peak at the same time. Opt-in like the others
// (LOAD_TEST=1, `npm run test:load`, the "Load test" workflow).
//
// 100 schools of 300 pupils (30,000 pupils), 12 classes and 10 subjects each, in one database.
// The app runs as 8 servers sharing the database (8 connection pools of 5 = 40 connections), as
// the host would start several copies at peak. It measures:
//   Score entry     every score sheet of every school saved and submitted (12,000 sheets of
//                   25 pupils), 200 teachers pressing Save at the same moment: each save under 2 s
//   Opening sheets  teachers opening score sheets while those saves run: under 2 s
//   Comments        class teacher and Head of School comments for every class (2,400 saves)
//   Result day      every Director approving and building report cards, all schools at once
//   Message tick    one run of the 5-minute job over all 100 schools on a busy morning
//                   (absence emails and staff invitations): inside its 4-minute budget
// Score saves use each school's Administrator ("Edit any score"): a teacher's save does the
// same work after a lighter permission check.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { classArms, pupilSubjects, pupils, subjects, termSchemes, terms } from "@/db/schema";
import { readEnv } from "@/config/env";
import { createDb, type Db } from "@/db/client";
import { withSchool } from "@/db/tenant";
import { runTick, TICK_BUDGET_MS } from "@/features/notices/tick";
import type { Actor } from "@/features/permissions/actor";
import { runImport } from "@/features/pupils/import";
import { approveAllComplete } from "@/features/results/approval";
import { saveComments } from "@/features/results/comments";
import { getSheet, saveSheet } from "@/features/results/sheets";
import { getClassCards } from "@/features/reports/cards";
import { addSubject, createClass } from "@/features/setup/classes";
import { createSession, openTerm } from "@/features/setup/terms";
import { inviteAllWaiting } from "@/features/users/service";
import { toCsv } from "@/lib/csv";
import { actorFor, createSchool, createUser } from "../helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "../helpers/test-database";
import { loadReport, loadTestWanted, pct, pool, timed } from "./measure";

const SCHOOLS = 100;
const PUPILS_PER_SCHOOL = 300;
const STAFF_PER_SCHOOL = 12;
const SERVERS = 8;
const AT_ONCE = 200;
const CLASSES = ["Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6"];
const ARMS = ["A", "B"];
const SUBJECTS = ["Mathematics", "English", "Basic Science", "Social Studies", "Civic Education", "Computer Studies", "CRS", "Yoruba", "French", "Creative Arts"];
// A Tuesday in the first term: 08:00 for the score entry, 10:45 for the message tick (after the
// 10:30 absence send time).
const NOW = new Date("2026-11-10T08:00:00+01:00");
const TICK_AT = new Date("2026-11-10T10:45:00+01:00");
// One guardian in ten has an email (the others only a phone, and no SMS provider is set up),
// so a morning with nobody scanned in queues about 3,000 absence emails across the schools.
const EMAIL_EVERY = 10;

type Sheet = { armId: string; subjectId: string; pupilIds: string[] };
type School = { id: string; admin: Actor; director: Actor; sheets: Sheet[]; arms: { id: string; pupilIds: string[] }[] };

const report = loadReport("Load test: 100 schools at peak");
const record = report.record;

describe.skipIf(!loadTestWanted)("load: 100 schools at exam-week peak", () => {
  let t: TestDatabase;
  const servers: { db: Db; end: () => Promise<void> }[] = [];
  const schools: School[] = [];
  // Requests are shared out over the servers in turn, as a load balancer would.
  let turn = 0;
  const server = () => servers[turn++ % SERVERS].db;

  beforeAll(async () => {
    t = await createTestDatabase();
    const url = new URL(readEnv().DATABASE_URL);
    url.pathname = `/${t.name}`;
    for (let i = 0; i < SERVERS; i++) {
      const { db, sql } = createDb(url.toString());
      servers.push({ db, end: () => sql.end() });
    }

    const header = ["admission_number", "first_name", "last_name", "date_of_birth", "gender", "class", "arm", "admission_date", "home_address", "guardian_name", "guardian_relationship", "guardian_phone", "guardian_email", "guardian2_name", "guardian2_relationship", "guardian2_phone", "guardian2_email"];
    for (let s = 0; s < SCHOOLS; s++) {
      const id = (await createSchool(t.db, `peak-${s}`)).id;
      const admin = await actorFor(t.db, await createUser(t.db, id, { email: `admin@peak${s}.test`, groups: ["administrator"] }));
      const director = await actorFor(t.db, await createUser(t.db, id, { email: `head@peak${s}.test`, groups: ["director"] }));
      // Staff with no password yet: "Invite everyone waiting" queues them for the tick.
      for (let i = 2; i < STAFF_PER_SCHOOL; i++) await createUser(t.db, id, { email: `staff${i}@peak${s}.test`, groups: [i % 3 ? "subject_teacher" : "class_teacher"], status: "invited" });

      await createSession(admin, { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] }, t.db);
      const [term] = await withSchool(id, (tx) => tx.select().from(terms).where(eq(terms.number, 1)), t.db);
      await openTerm(admin, term.id, t.db);
      for (const name of SUBJECTS) await addSubject(admin, { name, level: "primary" }, t.db);
      for (const name of CLASSES) await createClass(admin, { name, level: "primary", arms: ARMS }, t.db);
      await withSchool(
        id,
        (tx) =>
          tx.insert(termSchemes).values({
            schoolId: id,
            termId: term.id,
            level: "primary",
            components: [
              { key: "ca1", name: "CA 1", max: 20 },
              { key: "ca2", name: "CA 2", max: 20 },
              { key: "exam", name: "Exam", max: 60 },
            ],
            bands: [],
            passMark: 40,
          }),
        t.db,
      );

      const rows = Array.from({ length: PUPILS_PER_SCHOOL }, (_, i) => {
        const phone = `0805${String(s).padStart(3, "0")}${String(10000 + i).slice(1)}`;
        const email = i % EMAIL_EVERY === 0 ? `parent${i}@peak${s}.test` : "";
        return ["", `Pupil${i}`, `Peak${s}`, "14/03/2016", i % 2 ? "Male" : "Female", CLASSES[i % CLASSES.length], ARMS[Math.floor(i / CLASSES.length) % ARMS.length], "12/09/2022", "", `Parent ${i}`, "Mother", phone, email, "", "", "", ""];
      });
      expect((await runImport(admin, toCsv([header, ...rows]), "peak.csv", t.db)).imported).toBe(PUPILS_PER_SCHOOL);

      // Who sits each sheet (class and subject), read once so the saves send whole sheets.
      const { sheets, arms } = await withSchool(
        id,
        async (tx) => {
          const armRows = await tx.select({ id: classArms.id }).from(classArms);
          const kids = await tx.select({ id: pupils.id, armId: pupils.classArmId }).from(pupils);
          const links = await tx.select({ pupilId: pupilSubjects.pupilId, subjectId: pupilSubjects.subjectId }).from(pupilSubjects);
          const subjectIds = (await tx.select({ id: subjects.id }).from(subjects)).map((r) => r.id);
          const armOf = new Map(kids.map((k) => [k.id, k.armId!]));
          const bySheet = new Map<string, string[]>();
          for (const l of links) {
            const key = `${armOf.get(l.pupilId)}|${l.subjectId}`;
            bySheet.set(key, [...(bySheet.get(key) ?? []), l.pupilId]);
          }
          return {
            sheets: armRows.flatMap((a) => subjectIds.map((subjectId) => ({ armId: a.id, subjectId, pupilIds: bySheet.get(`${a.id}|${subjectId}`) ?? [] }))).filter((x) => x.pupilIds.length > 0),
            arms: armRows.map((a) => ({ id: a.id, pupilIds: kids.filter((k) => k.armId === a.id).map((k) => k.id) })),
          };
        },
        t.db,
      );
      schools.push({ id, admin, director, sheets, arms });
    }
  }, 3_600_000);

  afterAll(async () => {
    report.print();
    for (const s of servers) await s.end();
    await t?.drop();
  });

  it("saves and submits every score sheet of 100 schools, 200 at once, each under 2 seconds", async () => {
    const saves = schools.flatMap((s) =>
      s.sheets.map((sheet, n) => async () => {
        const rows = sheet.pupilIds.map((pupilId, i) => ({ pupilId, marks: { ca1: String(8 + ((i + n) % 12)), ca2: String(6 + ((i * 3 + n) % 14)), exam: String(20 + ((i * 7 + n) % 40)) }, rubricLevel: "", comment: "" }));
        return (await timed(() => saveSheet(s.admin, { armId: sheet.armId, subjectId: sheet.subjectId, rows, submit: true }, server()))).ms;
      }),
    );
    // Teachers opening sheets at the same time as the saves.
    const opens = schools.flatMap((s) => s.sheets.slice(0, 10).map((sheet) => async () => (await timed(() => getSheet(s.admin, sheet.armId, sheet.subjectId, server()))).ms));
    const started = performance.now();
    const [saveTimes, openTimes] = await Promise.all([pool(saves, AT_ONCE), pool(opens, 20)]);
    const minutes = (performance.now() - started) / 60_000;

    const p95 = pct(saveTimes, 95);
    record(`Score sheet save and submit, 95th percentile (${saveTimes.length.toLocaleString("en-GB")} sheets of ~25 pupils, ${AT_ONCE} at once, ${SERVERS} servers)`, `${Math.round(p95)} ms (median ${Math.round(pct(saveTimes, 50))} ms; all in ${minutes.toFixed(1)} min)`, "2,000 ms", p95 < 2000);
    const openP95 = pct(openTimes, 95);
    record(`Opening a score sheet during the saves, 95th percentile (${openTimes.length.toLocaleString("en-GB")} opens)`, `${Math.round(openP95)} ms`, "2,000 ms", openP95 < 2000);
    expect(saveTimes).toHaveLength(SCHOOLS * 12 * SUBJECTS.length);
    expect(p95).toBeLessThan(2000);
    expect(openP95).toBeLessThan(2000);
  }, 3_600_000);

  it("saves class teacher and Head of School comments for every class, 200 at once", async () => {
    const saves = schools.flatMap((s) =>
      s.arms.flatMap((arm) => [
        async () => (await timed(() => saveComments(s.admin, { armId: arm.id, field: "classTeacherComment", comments: arm.pupilIds.map((pupilId) => ({ pupilId, comment: "A steady term; keep reading every evening." })) }, server()))).ms,
        async () => (await timed(() => saveComments(s.director, { armId: arm.id, field: "headComment", comments: arm.pupilIds.map((pupilId) => ({ pupilId, comment: "Good effort. Well done." })) }, server()))).ms,
      ]),
    );
    const times = await pool(saves, AT_ONCE);
    const p95 = pct(times, 95);
    record(`Comments save, 95th percentile (${times.length.toLocaleString("en-GB")} class saves of ~25 pupils, ${AT_ONCE} at once)`, `${Math.round(p95)} ms`, "2,000 ms", p95 < 2000);
    expect(p95).toBeLessThan(2000);
  }, 1_800_000);

  it("every Director approves and builds report cards at the same time", async () => {
    const perClass: number[] = [];
    const { ms, value } = await timed(() =>
      pool(
        schools.map((s) => async () => {
          await approveAllComplete(s.director, server());
          let cards = 0;
          for (const arm of s.arms) {
            const one = await timed(() => getClassCards(s.director, { armId: arm.id }, server()));
            perClass.push(one.ms);
            cards += one.value.cards.length;
          }
          return cards;
        }),
        SCHOOLS,
      ),
    );
    expect(value.every((n) => n === PUPILS_PER_SCHOOL)).toBe(true);
    const p95 = pct(perClass, 95);
    record("Report cards, one class, 95th percentile (100 Directors at once)", `${Math.round(p95)} ms`, "2,000 ms", p95 < 2000);
    record("Approve and build all 30,000 report cards (100 schools at once)", `${(ms / 1000).toFixed(1)} s`, "600 s", ms < 600_000);
    expect(p95).toBeLessThan(2000);
    expect(ms).toBeLessThan(600_000);
  }, 1_800_000);

  it("runs the 5-minute message job over all 100 schools inside its time budget", async () => {
    for (const s of schools) await inviteAllWaiting(s.admin, t.db, TICK_AT);
    // The job runs on one server, like the scheduler's single call.
    const { ms, value } = await timed(() => runTick(TICK_AT, servers[0].db));
    record(
      "Message job, one run over 100 schools (absence emails and staff invitations)",
      `${(ms / 1000).toFixed(1)} s; ${value.queued.toLocaleString("en-GB")} queued, ${value.sent.toLocaleString("en-GB")} sent, ${value.invitationsSent.toLocaleString("en-GB")} invitations, ${value.schoolsLeft} schools left, ${value.errors} errors`,
      `${TICK_BUDGET_MS / 60_000} min, every school`,
      value.schoolsLeft === 0 && value.errors === 0 && ms < TICK_BUDGET_MS,
    );
    expect(value.errors).toBe(0);
    expect(value.schoolsLeft).toBe(0);
    expect(value.invitationsSent).toBe(SCHOOLS * (STAFF_PER_SCHOOL - 2));
    expect(ms).toBeLessThan(TICK_BUDGET_MS);
  }, 900_000);
});
