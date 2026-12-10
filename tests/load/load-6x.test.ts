// S17 load test at 6× Wakefield (brief section 20.1). Opt-in: runs only with LOAD_TEST=1
// (`npm run test:load`, and the "Load test" GitHub workflow), never in the normal checks.
//
// Six schools of 350 pupils (2,100 pupils) and 57 staff accounts each (340 staff) in one
// database, all peaking at the same time, as the brief asks ("must still hold when several
// schools peak at the same time"). It measures the server side of each target:
//   Gate scan     every scan (look up + record) under 1 s at the 95th percentile
//   Result day    350 report cards per school in under 10 minutes (all six schools at once)
//                 500 parents opening result links in one hour without errors
//   Page speed    main pages' data under 2 s at the 95th percentile (the phone's own load is
//                 measured by hand: docs/operations/quality-targets.md)
// The numbers are printed and, in GitHub Actions, written to the job summary.
import { appendFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { classApprovals, classArms, pupilSubjects, pupils, subjectResults, termSchemes, terms } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { lookupGateCode, recordGateScan } from "@/features/attendance/gate";
import { getHome } from "@/features/dashboard/home";
import type { Actor } from "@/features/permissions/actor";
import { makeProposal } from "@/features/promotion/proposal";
import { runImport } from "@/features/pupils/import";
import { listPupils } from "@/features/pupils/pupils";
import { getClassCards } from "@/features/reports/cards";
import { createResultLinks, getResultLink, listResultLinks } from "@/features/result-links/links";
import { checkLinkDigits, viewResultLink } from "@/features/result-links/viewer";
import { addSubject, createClass } from "@/features/setup/classes";
import { createSession, openTerm } from "@/features/setup/terms";
import { toCsv } from "@/lib/csv";
import { actorFor, createSchool, createUser } from "../helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "../helpers/test-database";

const SCHOOLS = 6;
const PUPILS_PER_SCHOOL = 350;
const STAFF_PER_SCHOOL = 57;
const CLASSES = ["Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6"];
const ARMS = ["A", "B"];
const SUBJECTS = ["Mathematics", "English", "Basic Science", "Social Studies", "Civic Education", "Computer Studies", "CRS", "Yoruba", "French", "Creative Arts"];
// A Tuesday morning in the first term, so the gate is open.
const NOW = new Date("2026-11-10T08:00:00+01:00");

type School = { id: string; admin: Actor; director: Actor; gate: Actor; numbers: string[]; phones: Map<string, string> };

const pct = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0;
};
async function timed<T>(work: () => Promise<T>): Promise<{ ms: number; value: T }> {
  const t = performance.now();
  const value = await work();
  return { ms: performance.now() - t, value };
}
// Runs tasks with at most `limit` at once, like many phones at the same moment.
async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out: T[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < tasks.length) {
        const i = next++;
        out[i] = await tasks[i]();
      }
    }),
  );
  return out;
}
const report: string[] = ["## Load test at 6× Wakefield", "", "| Target | Measured | Limit | Result |", "|---|---|---|---|"];
function record(target: string, measured: string, limit: string, ok: boolean) {
  report.push(`| ${target} | ${measured} | ${limit} | ${ok ? "pass" : "FAIL"} |`);
  // One line per result in load-results.txt; the workflow turns each into a notice on the run
  // page (readable without signing in to GitHub) and the job summary.
  appendFileSync("load-results.txt", `${target}: ${measured} (limit ${limit}) ${ok ? "pass" : "FAIL"}\n`);
}

// `npm run test:load` sets npm_lifecycle_event, so it works the same on Windows and Linux.
const wanted = Boolean(process.env.LOAD_TEST) || process.env.npm_lifecycle_event === "test:load";

describe.skipIf(!wanted)("load at 6× Wakefield", () => {
  let t: TestDatabase;
  const schools: School[] = [];

  beforeAll(async () => {
    t = await createTestDatabase();
    for (let s = 0; s < SCHOOLS; s++) {
      const id = (await createSchool(t.db, `load-${s}`)).id;
      const admin = await actorFor(t.db, await createUser(t.db, id, { email: `admin@load${s}.test`, groups: ["administrator"] }));
      const director = await actorFor(t.db, await createUser(t.db, id, { email: `head@load${s}.test`, groups: ["director"] }));
      const gate = await actorFor(t.db, await createUser(t.db, id, { email: `gate@load${s}.test`, groups: ["gate_staff"] }));
      for (let i = 3; i < STAFF_PER_SCHOOL; i++) await createUser(t.db, id, { email: `staff${i}@load${s}.test`, groups: [i % 3 ? "subject_teacher" : "class_teacher"] });

      await createSession(admin, { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] }, t.db);
      const [term] = await withSchool(id, (tx) => tx.select().from(terms).where(eq(terms.number, 1)), t.db);
      await openTerm(admin, term.id, t.db);
      for (const name of SUBJECTS) await addSubject(admin, { name, level: "primary" }, t.db);
      for (const name of CLASSES) await createClass(admin, { name, level: "primary", arms: ARMS }, t.db);
      await withSchool(id, (tx) => tx.insert(termSchemes).values({ schoolId: id, termId: term.id, level: "primary", components: [{ key: "exam", name: "Exam", max: 100 }], bands: [], passMark: 40 }), t.db);

      // 350 pupils through the real import, each with a guardian phone (the link digits).
      const phones = new Map<string, string>();
      const rows = Array.from({ length: PUPILS_PER_SCHOOL }, (_, i) => {
        const phone = `0803${String(s).padStart(2, "0")}${String(10000 + i).slice(1)}`;
        const first = `Pupil${i}`;
        phones.set(`${first} School${s}`, phone);
        return ["", first, `School${s}`, "14/03/2016", i % 2 ? "Male" : "Female", CLASSES[i % CLASSES.length], ARMS[Math.floor(i / CLASSES.length) % ARMS.length], "12/09/2022", "", `Parent ${i}`, "Mother", phone, "", "", "", "", ""];
      });
      const header = ["admission_number", "first_name", "last_name", "date_of_birth", "gender", "class", "arm", "admission_date", "home_address", "guardian_name", "guardian_relationship", "guardian_phone", "guardian_email", "guardian2_name", "guardian2_relationship", "guardian2_phone", "guardian2_email"];
      expect((await runImport(admin, toCsv([header, ...rows]), "load.csv", t.db)).imported).toBe(PUPILS_PER_SCHOOL);

      // First term results for every subject, approved for every class.
      await withSchool(
        id,
        async (tx) => {
          const kids = await tx.select({ id: pupils.id, armId: pupils.classArmId }).from(pupils);
          const links = await tx.select().from(pupilSubjects);
          const armOf = new Map(kids.map((k) => [k.id, k.armId!]));
          const values = links.map((l, i) => ({ schoolId: id, termId: term.id, pupilId: l.pupilId, subjectId: l.subjectId, classArmId: armOf.get(l.pupilId)!, marks: { exam: 35 + ((i * 7) % 60) } }));
          for (let i = 0; i < values.length; i += 1000) await tx.insert(subjectResults).values(values.slice(i, i + 1000));
          const arms = await tx.select({ id: classArms.id }).from(classArms);
          await tx.insert(classApprovals).values(arms.map((a) => ({ schoolId: id, termId: term.id, classArmId: a.id })));
        },
        t.db,
      );
      const numbers = (await withSchool(id, (tx) => tx.select({ n: pupils.admissionNumber }).from(pupils), t.db)).map((p) => p.n);
      schools.push({ id, admin, director, gate, numbers, phones });
    }
  }, 1_800_000);

  afterAll(async () => {
    const text = report.join("\n");
    console.log(`\n${text}\n`);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
    await t?.drop();
  });

  it("gate scans stay under 1 second with every school's gate busy", async () => {
    // 100 arrivals per school, 4 phones per school scanning at once (24 at once in all).
    const tasks = schools.flatMap((s) =>
      s.numbers.slice(0, 100).map((code) => async () => {
        const { ms } = await timed(async () => {
          const family = await lookupGateCode(s.gate, code, NOW, t.db);
          await recordGateScan(s.gate, { direction: "in", pupilIds: family.children.map((c) => c.id) }, NOW, t.db);
        });
        return ms;
      }),
    );
    const times = await pool(tasks, 4 * SCHOOLS);
    const p95 = pct(times, 95);
    record("Gate scan, 95th percentile (600 scans, 24 at once)", `${Math.round(p95)} ms (median ${Math.round(pct(times, 50))} ms)`, "1,000 ms", p95 < 1000);
    expect(p95).toBeLessThan(1000);
  }, 600_000);

  it("prints 350 report cards per school in under 10 minutes, all schools at once", async () => {
    const { ms, value } = await timed(() =>
      Promise.all(
        schools.map(async (s) => {
          const arms = await withSchool(s.id, (tx) => tx.select({ id: classArms.id }).from(classArms), t.db);
          let cards = 0;
          for (const arm of arms) cards += (await getClassCards(s.director, { armId: arm.id }, t.db)).cards.length;
          return cards;
        }),
      ),
    );
    expect(value.every((n) => n === PUPILS_PER_SCHOOL)).toBe(true);
    record("Report cards, 2,100 (350 per school, six schools at once)", `${(ms / 1000).toFixed(1)} s`, "600 s", ms < 600_000);
    expect(ms).toBeLessThan(600_000);
  }, 900_000);

  it("serves 500 parents opening result links without errors", async () => {
    const opens: (() => Promise<{ ok: boolean; ms: number }>)[] = [];
    for (const s of schools) {
      const arms = await withSchool(s.id, (tx) => tx.select({ id: classArms.id }).from(classArms), t.db);
      const term = (await listResultLinks(s.admin, undefined, NOW, t.db)).term;
      for (const arm of arms) await createResultLinks(s.admin, { armId: arm.id, termId: term.id, expiresOn: "2026-12-31" }, NOW, t.db);
      const rows = (await listResultLinks(s.admin, term.id, NOW, t.db)).rows.slice(0, Math.ceil(500 / SCHOOLS));
      for (const row of rows) {
        const url = (await getResultLink(s.admin, row.id, NOW, t.db)).url!;
        const token = url.split("/r/")[1];
        const digits = s.phones.get(row.pupilName)!.slice(-4);
        opens.push(async () => {
          const { ms, value } = await timed(async () => {
            const check = await checkLinkDigits(token, digits, NOW, t.db);
            if (!check.ok) return false;
            return (await viewResultLink(token, check.pass, NOW, t.db)).kind === "card";
          });
          return { ok: value, ms };
        });
      }
    }
    const opened = (await pool(opens.slice(0, 500), 25)).filter(Boolean);
    const errors = opened.filter((o) => !o.ok).length;
    const p95 = pct(opened.map((o) => o.ms), 95);
    record("Result links, 500 parents (25 at once)", `${opened.length} opened, ${errors} errors, 95th percentile ${Math.round(p95)} ms`, "0 errors", errors === 0 && opened.length === 500);
    expect(opened).toHaveLength(500);
    expect(errors).toBe(0);
  }, 900_000);

  it("keeps the main pages' server work under 2 seconds", async () => {
    const tasks = schools.flatMap((s) => [
      ...Array.from({ length: 10 }, () => () => timed(() => getHome(s.director, NOW, t.db)).then((r) => r.ms)),
      ...Array.from({ length: 10 }, () => () => timed(() => listPupils(s.admin, {}, t.db)).then((r) => r.ms)),
    ]);
    const times = await pool(tasks, 2 * SCHOOLS);
    const p95 = pct(times, 95);
    record("Home dashboard and pupil list data, 95th percentile (120 loads)", `${Math.round(p95)} ms`, "2,000 ms", p95 < 2000);
    expect(p95).toBeLessThan(2000);
    // Promotion is a once-a-year job; recorded for information.
    const { ms } = await timed(() => makeProposal(schools[0].director, t.db));
    record("Promotion proposal, 350 pupils (information)", `${(ms / 1000).toFixed(1)} s`, "—", true);
  }, 600_000);
});
