// Every S1 table: school A's context never sees school B's rows, even with no filter.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import {
  auditLog,
  groupPermissions,
  groups,
  sessions,
  accountLinks,
  userGroups,
  users,
} from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { recordAudit } from "@/features/audit/record";
import { createSession } from "@/features/auth/sessions";
import { createAccountLink } from "@/features/auth/account-links";
import { createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

describe("S1 tenant isolation", () => {
  let t: TestDatabase;
  let schoolA: string;
  let schoolB: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    schoolA = (await createSchool(t.db, "iso-a")).id;
    schoolB = (await createSchool(t.db, "iso-b")).id;
    for (const [schoolId, tag] of [
      [schoolA, "a"],
      [schoolB, "b"],
    ] as const) {
      const user = await createUser(t.db, schoolId, { email: `${tag}@test.ng`, groups: ["administrator"] });
      await createSession(t.db, user, "Chrome/1 Windows");
      await createAccountLink(t.db, { schoolId, userId: user.id, kind: "invitation", createdBy: null });
      await recordAudit(t.db, { schoolId, actorUserId: user.id, actorName: tag, action: "test", summary: "x" });
    }
  });

  afterAll(async () => {
    await t?.drop();
  });

  const tables = { users, groups, userGroups, groupPermissions, sessions, accountLinks, auditLog };

  for (const [name, table] of Object.entries(tables)) {
    it(`${name}: school A sees only its own rows without any filter`, async () => {
      const rows = await withSchool(schoolA, (tx) => tx.select().from(table), t.db);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.schoolId === schoolA)).toBe(true);
    });
  }

  it("the audit log cannot be edited or deleted by the app", async () => {
    await expect(
      withSchool(schoolA, (tx) => tx.execute(sql`update audit_log set summary = 'changed'`), t.db),
    ).rejects.toThrow();
    await expect(
      withSchool(schoolA, (tx) => tx.execute(sql`delete from audit_log`), t.db),
    ).rejects.toThrow();
  });

  it("new schools get the 11 standard groups automatically", async () => {
    const rows = await withSchool(schoolB, (tx) => tx.select().from(groups), t.db);
    expect(rows).toHaveLength(11);
  });
});
