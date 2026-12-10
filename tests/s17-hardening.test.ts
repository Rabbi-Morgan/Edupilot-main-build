// S17 hardening: past results import (read, check, import, duplicates, undo, the pupil's
// record), rate limits, error alerts, job heartbeats, permissions and tenant isolation.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { appErrors, historyResults, importBatches, pupils, rateLimitHits } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { readHistoryRow, readScore, readSession, readTerm, type HistoryColumn } from "@/features/history/rules";
import { checkHistoryImport, getPupilHistory, listImports, runHistoryImport, undoHistoryImport } from "@/features/history/service";
import { fingerprintOf, placeOf, recordError } from "@/features/operations/errors";
import { lastJobRun, noteJobFinished } from "@/features/operations/jobs";
import { hit } from "@/features/operations/rate-limit";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

describe("reading a past results row (no database)", () => {
  it("understands sessions, terms and scores the way old sheets write them", () => {
    expect(readSession("2022/23")).toBe("2022/23");
    expect(readSession("2022/2023")).toBe("2022/23");
    expect(readSession("2022-2023")).toBe("2022/23");
    expect(readSession("2022/24")).toBeNull();
    expect(readSession("Session 3")).toBeNull();
    expect(readTerm("First term")).toBe(1);
    expect(readTerm("Term 2")).toBe(2);
    expect(readTerm("3rd")).toBe(3);
    expect(readTerm("4")).toBeNull();
    expect(readScore("78")).toBe(78);
    expect(readScore("64.45")).toBe(64.5);
    expect(readScore("90%")).toBe(90);
    expect(readScore("")).toBeNull();
    expect(readScore("101")).toBe("bad");
    expect(readScore("A")).toBe("bad");
  });

  it("checks a row and says what is wrong", () => {
    const row = (values: Partial<Record<HistoryColumn, string>>) => (c: HistoryColumn) => values[c] ?? "";
    const find = (n: string) => (n === "WIS/1" ? "pupil-1" : undefined);
    const good = { admission_number: "WIS/1", session: "2022/23", term: "1", class: "Primary 3A", subject: "Mathematics", score: "78" };
    expect(readHistoryRow(row(good), find)).toEqual({ pupilId: "pupil-1", sessionName: "2022/23", term: 1, className: "Primary 3A", subject: "Mathematics", score: 78, grade: "", comment: "" });
    expect(readHistoryRow(row({ ...good, admission_number: "WIS/9" }), find)).toMatch("No pupil with admission number WIS/9");
    expect(readHistoryRow(row({ ...good, term: "5" }), find)).toMatch("Term must be 1, 2 or 3");
    expect(readHistoryRow(row({ ...good, score: "", grade: "" }), find)).toBe("Score, grade or comment needed");
    // Early years: a comment alone is a result.
    expect(readHistoryRow(row({ ...good, score: "", comment: "Counts to 20" }), find)).toMatchObject({ score: null, comment: "Counts to 20" });
  });
});

describe("operations (no database)", () => {
  it("groups errors by place, not by pupil", () => {
    expect(placeOf("/pupils/0b8f4c1e-2d3a-4b5c-8d9e-0f1a2b3c4d5e/edit?tab=1")).toBe("/pupils/:id/edit");
    expect(placeOf("/r/abc/42")).toBe("/r/abc/:n");
    const a = fingerprintOf({ place: "GET /pupils/:id", message: "boom\nat line 1" });
    const b = fingerprintOf({ place: "GET /pupils/:id", message: "boom\nat line 2" });
    expect(a).toBe(b);
    expect(fingerprintOf({ place: "GET /fees", message: "boom" })).not.toBe(a);
  });
});

describe("S17 with a database", () => {
  let t: TestDatabase;
  let school: string;
  let other: string;
  let admin: Actor;
  let office: Actor;
  let teacher: Actor;
  let otherAdmin: Actor;
  let amina: string;
  let aminaNumber: string;
  let bayoNumber: string;

  const csv = (...rows: string[]) => ["admission_number,pupil_name,session,term,class,subject,score,grade,comment", ...rows].join("\n");

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s17-school")).id;
    other = (await createSchool(t.db, "s17-other")).id;
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    office = await make("office@t.ng", ["administration"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    otherAdmin = await make("other@t.ng", ["administrator"], other);
    await createClass(admin, { name: "Primary 5", level: "primary", arms: ["A"] }, t.db);
    const [arm] = await withSchool(school, (tx) => tx.execute<{ id: string }>(sql`select id from class_arms limit 1`), t.db);
    const add = (firstName: string, phone: string) =>
      createPupil(
        admin,
        {
          firstName,
          lastName: "Okafor",
          dateOfBirth: "2015-03-14",
          gender: "female",
          classArmId: arm.id,
          admissionDate: "2022-09-12",
          homeAddress: "",
          guardian: { fullName: `Parent of ${firstName}`, relationship: "Mother", phone, email: "" },
        },
        t.db,
      );
    amina = (await add("Amina", "08035550101")).id;
    const bayo = (await add("Bayo", "08035550102")).id;
    const numbers = await withSchool(school, (tx) => tx.select({ id: pupils.id, n: pupils.admissionNumber }).from(pupils), t.db);
    aminaNumber = numbers.find((p) => p.id === amina)!.n;
    bayoNumber = numbers.find((p) => p.id === bayo)!.n;
  });

  afterAll(async () => {
    await t?.drop();
  });

  it("lets only Administrator and Administration import past results", async () => {
    await expect(checkHistoryImport(teacher, csv(), t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(runHistoryImport(teacher, csv(), "x.csv", t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listImports(teacher, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(undoHistoryImport(teacher, "00000000-0000-0000-0000-000000000000", t.db)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await listImports(office, t.db)).toEqual([]);
  });

  it("checks a file without saving, with each bad row and its reason", async () => {
    await expect(checkHistoryImport(office, "name,score\nAmina,4", t.db)).rejects.toThrow("missing these columns");
    const file = csv(
      `${aminaNumber},Amina,2022/23,1,Primary 3A,Mathematics,78,B,`,
      `${aminaNumber},Amina,2022/23,1,Primary 3A,English,84,A,Reads well`,
      `${aminaNumber},Amina,2022/23,1,Primary 3A,English,84,A,Twice in one file`,
      `WIS/0000,Nobody,2022/23,1,Primary 3A,English,50,,`,
      `${bayoNumber},Bayo,2022/23,Fifth,Primary 3A,English,50,,`,
    );
    const check = await checkHistoryImport(office, file, t.db);
    expect(check).toMatchObject({ total: 5, readyCount: 2, problemCount: 2, duplicateCount: 1, sessions: ["2022/23"] });
    expect(check.problems.map((p) => p.row)).toEqual([5, 6]);
    expect(check.errorReport).toContain("No pupil with admission number WIS/0000");
    const saved = await withSchool(school, (tx) => tx.select().from(historyResults), t.db);
    expect(saved).toHaveLength(0);
  });

  it("imports one batch, shows it on the pupil's record, skips repeats and undoes as a unit", async () => {
    const first = csv(
      `${aminaNumber},Amina,2022/23,1,Primary 3A,Mathematics,78,B,`,
      `${aminaNumber},Amina,2022/23,1,Primary 3A,English,84,A,Reads well`,
      `${aminaNumber},Amina,2023/24,2,Primary 4A,Mathematics,90,A,`,
    );
    const result = await runHistoryImport(office, first, "history_2022.csv", t.db);
    expect(result).toMatchObject({ imported: 3, problemCount: 0 });
    const [audit] = await withSchool(school, (tx) => tx.execute<{ action: string }>(sql`select action from audit_log where action = 'history.imported'`), t.db);
    expect(audit.action).toBe("history.imported");

    // A class teacher who may see the pupil sees the past results, newest first.
    const past = await getPupilHistory(teacher, amina, t.db);
    expect(past.map((p) => `${p.sessionName} ${p.term}`)).toEqual(["2023/24 2", "2022/23 1"]);
    expect(past[1]).toMatchObject({ className: "Primary 3A", average: 81 });

    // The same file again: nothing new, every row a duplicate (never overwritten).
    const again = await checkHistoryImport(office, first, t.db);
    expect(again).toMatchObject({ readyCount: 0, duplicateCount: 3 });
    await expect(runHistoryImport(office, first, "again.csv", t.db)).rejects.toBeInstanceOf(InputError);

    const [batch] = await listImports(admin, t.db);
    expect(batch).toMatchObject({ fileName: "history_2022.csv", accepted: 3, rejected: 0, status: "committed", runBy: expect.any(String) });
    await undoHistoryImport(admin, batch.id, t.db);
    expect(await getPupilHistory(teacher, amina, t.db)).toEqual([]);
    expect((await listImports(admin, t.db))[0].status).toBe("undone");
    await expect(undoHistoryImport(admin, batch.id, t.db)).rejects.toThrow("already undone");
    // After an undo the same file can be imported again.
    expect(await checkHistoryImport(office, first, t.db)).toMatchObject({ readyCount: 3, duplicateCount: 0 });
  });

  it("keeps imports inside their own school (tenant isolation)", async () => {
    expect(await listImports(otherAdmin, t.db)).toEqual([]);
    expect(await getPupilHistory(otherAdmin, amina, t.db)).toEqual([]);
    const theirs = await withSchool(other, (tx) => tx.select().from(importBatches), t.db);
    expect(theirs).toHaveLength(0);
    // Pupils of another school are unknown to its import.
    const check = await checkHistoryImport(otherAdmin, csv(`${aminaNumber},Amina,2022/23,1,Primary 3A,Mathematics,78,,`), t.db);
    expect(check).toMatchObject({ readyCount: 0, problemCount: 1 });
    await expect(
      withSchool(other, (tx) => tx.insert(importBatches).values({ schoolId: school, kind: "history", fileName: "x", fileText: "", accepted: 0, rejected: 0 }), t.db),
    ).rejects.toThrow();
  });

  it("counts rate-limit hits per action and caller, and starts again after the window", async () => {
    const limit = { action: "test", max: 2, windowSeconds: 60 };
    expect(await hit(limit, "a@t.ng", t.db)).toBe(true);
    expect(await hit(limit, "A@T.NG", t.db)).toBe(true);
    expect(await hit(limit, "a@t.ng", t.db)).toBe(false);
    expect(await hit(limit, "b@t.ng", t.db)).toBe(true);
    // Keys are hashes: no address is stored.
    const keys = await t.db.select({ key: rateLimitHits.key }).from(rateLimitHits);
    expect(keys.every((k) => !k.key.includes("@"))).toBe(true);
    await t.db.update(rateLimitHits).set({ windowStartedAt: new Date(Date.now() - 120_000) });
    expect(await hit(limit, "a@t.ng", t.db)).toBe(true);
  });

  it("records server errors and job runs", async () => {
    const report = { place: "GET /fees", message: "connection reset" };
    expect(await recordError(report, t.db)).toEqual({ alerted: false });
    await recordError(report, t.db);
    const rows = await t.db.select().from(appErrors).where(eq(appErrors.place, "GET /fees"));
    expect(rows).toHaveLength(2);
    expect(rows[0].fingerprint).toBe(rows[1].fingerprint);

    expect(await lastJobRun("tick", t.db)).toBeNull();
    await noteJobFinished("tick", "{}", t.db);
    const last = await lastJobRun("tick", t.db);
    expect(Date.now() - last!.getTime()).toBeLessThan(60_000);
  });
});
