// Proves school A can never see or write school B's rows, even when app code
// forgets the school_id filter. Uses the REMOVABLE school_notes example table.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { schoolNotes, schools } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

describe("tenant isolation", () => {
  let testDb: TestDatabase;
  let schoolA: string;
  let schoolB: string;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    // Setup uses the owner connection on purpose: it is creating fixtures for two schools.
    const [a, b] = await testDb.db
      .insert(schools)
      .values([
        { name: "School A", slug: "school-a" },
        { name: "School B", slug: "school-b" },
      ])
      .returning({ id: schools.id });
    schoolA = a.id;
    schoolB = b.id;
    await testDb.db.insert(schoolNotes).values([
      { schoolId: schoolA, body: "A note 1" },
      { schoolId: schoolA, body: "A note 2" },
      { schoolId: schoolB, body: "B secret" },
    ]);
  });

  afterAll(async () => {
    await testDb?.drop();
  });

  it("returns only school A rows when the query filters correctly", async () => {
    const rows = await withSchool(
      schoolA,
      (tx) => tx.select().from(schoolNotes).where(eq(schoolNotes.schoolId, schoolA)),
      testDb.db,
    );
    expect(rows.map((r) => r.body).sort()).toEqual(["A note 1", "A note 2"]);
  });

  it("still returns only school A rows when the code FORGETS the filter", async () => {
    const rows = await withSchool(schoolA, (tx) => tx.select().from(schoolNotes), testDb.db);
    expect(rows.map((r) => r.body).sort()).toEqual(["A note 1", "A note 2"]);
    expect(rows.every((r) => r.schoolId === schoolA)).toBe(true);
  });

  it("returns nothing when school A asks for school B rows explicitly", async () => {
    const rows = await withSchool(
      schoolA,
      (tx) => tx.select().from(schoolNotes).where(eq(schoolNotes.schoolId, schoolB)),
      testDb.db,
    );
    expect(rows).toHaveLength(0);
  });

  it("shows a school only its own row in the schools table", async () => {
    const rows = await withSchool(schoolB, (tx) => tx.select().from(schools), testDb.db);
    expect(rows.map((r) => r.slug)).toEqual(["school-b"]);
  });

  it("refuses to write a row for another school", async () => {
    await expect(
      withSchool(
        schoolA,
        (tx) => tx.insert(schoolNotes).values({ schoolId: schoolB, body: "sneaky" }),
        testDb.db,
      ),
    ).rejects.toThrow();
  });

  it("cannot update or delete another school's rows", async () => {
    await withSchool(
      schoolA,
      async (tx) => {
        await tx.update(schoolNotes).set({ body: "changed" });
        await tx.delete(schoolNotes).where(eq(schoolNotes.schoolId, schoolB));
      },
      testDb.db,
    );
    const [bRow] = await testDb.db
      .select()
      .from(schoolNotes)
      .where(eq(schoolNotes.schoolId, schoolB));
    expect(bRow.body).toBe("B secret");
  });

  it("does not leak the school id to the next query on the same connection", async () => {
    await withSchool(schoolA, (tx) => tx.select().from(schoolNotes), testDb.db);
    const [row] = await testDb.sql<{ value: string | null }[]>`
      select current_setting('app.school_id', true) as value`;
    expect(row.value ?? "").toBe("");
  });

  it("rejects a missing or malformed school id before touching the database", async () => {
    await expect(withSchool("", async () => 1, testDb.db)).rejects.toThrow("valid school id");
    await expect(withSchool("not-a-uuid", async () => 1, testDb.db)).rejects.toThrow(
      "valid school id",
    );
  });
});
