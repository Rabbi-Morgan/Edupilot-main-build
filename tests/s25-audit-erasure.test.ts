// S25 platform audit and data export and erasure (plan S25, Figma P05, P06). Acceptance: an erased
// school's data is gone from the database (and so from every later backup); the audit keeps the
// fact of erasure only. Also: audit entries cannot be changed or deleted, failed sign-ins are
// recorded, exports hold the school's tables without secrets, and the steps hold.
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { academicSessions, families, invoices, platformAudit, platformErasures, platformExports, pupils, schools, terms } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { makeOwner, setOwnerPassword, signInOwner, type Owner } from "@/features/platform/accounts";
import { listPlatformAudit, resultOf } from "@/features/platform/audit-log";
import { cancelErasure, eraseSchool, getErasure, rowsOfSchool, startErasure } from "@/features/platform/erasure";
import { erasureSteps, letterType, mayErase, sameName } from "@/features/platform/erasure-rules";
import { keepColumn, tablesFor } from "@/features/platform/export-rules";
import { clearExpiredExports, downloadExport, exportState, listExports, prepareNextExport, requestExport } from "@/features/platform/exports";
import { InputError } from "@/lib/input-error";
import { createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const DAY = 86_400_000;
const PDF = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(200)]);

describe("rules (no database)", () => {
  it("unlocks step 4 only after the hold, with the final export ready", () => {
    const e = { status: "hold" as const, holdEndsOn: "2027-03-15", finalExportReadyAt: new Date("2027-03-01") };
    expect(mayErase(e, "2027-03-14")).toBe(false);
    expect(mayErase(e, "2027-03-15")).toBe(true);
    expect(mayErase({ ...e, finalExportReadyAt: null }, "2027-03-20")).toBe(false);
    expect(erasureSteps(e, "2027-03-10")).toEqual({ request: "done", export: "done", hold: "in_progress", erase: "locked" });
    expect(erasureSteps({ ...e, status: "cancelled" }, "2027-03-20").erase).toBe("cancelled");
  });

  it("checks the letter, the typed name, and what an export holds", () => {
    expect(letterType(PDF)).toBe("application/pdf");
    expect(letterType(Buffer.from("hello"))).toBeNull();
    expect(sameName("  riverside  nursery and primary ", "Riverside Nursery and Primary")).toBe(true);
    expect(sameName("Riverside", "Riverside Nursery and Primary")).toBe(false);
    expect(tablesFor("full", ["pupils", "user_passwords", "sessions", "staff"])).toEqual(["pupils", "staff"]);
    expect(tablesFor("pupils", ["pupils", "guardians", "staff"])).toEqual(["pupils", "guardians"]);
    expect(keepColumn("password_hash", "text")).toBe(false);
    expect(keepColumn("qr_token", "text")).toBe(false);
    expect(keepColumn("photo", "bytea")).toBe(false);
    expect(keepColumn("first_name", "text")).toBe(true);
    expect(resultOf("owner.sign_in_failed")).toBe("Blocked");
    expect(resultOf("support.requested")).toBe("Waiting");
  });
});

describe("platform audit, export and erasure", { timeout: 300_000 }, () => {
  let t: TestDatabase;
  let owner: Owner;
  let support: Owner;

  async function consoleAccount(name: string, email: string, role: "owner" | "support"): Promise<Owner> {
    const made = await makeOwner(name, email, t.db, new Date(), role);
    return { id: made.ownerId, fullName: name, email, role };
  }

  // A school with an Administrator, a family with a pupil, a session, a term and an invoice
  // (the invoice holds a "restrict" link to the term).
  async function schoolWithData(slug: string) {
    const school = await createSchool(t.db, slug);
    await createUser(t.db, school.id, { email: `head@${slug}.test`, name: `Head ${slug}`, groups: ["administrator"] });
    await withSchool(
      school.id,
      async (tx) => {
        const [family] = await tx.insert(families).values({ schoolId: school.id, name: "Obi family", qrToken: `${slug}-family` }).returning();
        const [pupil] = await tx
          .insert(pupils)
          .values({ schoolId: school.id, familyId: family.id, firstName: "Ada", lastName: `Obi-${slug}`, admissionNumber: "P-0001", dateOfBirth: "2016-05-01", gender: "female", admissionDate: "2024-09-09" })
          .returning();
        const [session] = await tx.insert(academicSessions).values({ schoolId: school.id, name: "2026/2027" }).returning();
        const [term] = await tx.insert(terms).values({ schoolId: school.id, sessionId: session.id, number: 1, opensOn: "2026-09-07", closesOn: "2026-12-11" }).returning();
        await tx.insert(invoices).values({ schoolId: school.id, pupilId: pupil.id, termId: term.id, number: `INV-${slug}`, issuedOn: "2026-09-01", dueOn: "2026-09-30" });
      },
      t.db,
    );
    return school;
  }

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await consoleAccount("Omobolaji Faruq", "owner@edupilot.test", "owner");
    support = await consoleAccount("Tobi Support", "support@edupilot.test", "support");
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  it("audit entries cannot be changed or deleted, by anyone; failed sign-ins are recorded", async () => {
    const made = await makeOwner("Second Owner", "second@edupilot.test", t.db);
    await setOwnerPassword(made.token, "lantern-orchard-47", "lantern-orchard-47", new Date(), t.db);
    await expect(signInOwner({ email: "second@edupilot.test", password: "wrong-password-1" }, new Date(), t.db)).rejects.toThrow(InputError);
    const [failed] = await t.db.select().from(platformAudit).where(eq(platformAudit.action, "owner.sign_in_failed"));
    expect(failed).toMatchObject({ ownerName: "Second Owner", summary: "Failed sign-in, wrong password" });
    // The owner connection is refused too.
    await expect(t.db.update(platformAudit).set({ summary: "changed" }).where(eq(platformAudit.id, failed.id))).rejects.toThrow();
    await expect(t.db.delete(platformAudit).where(eq(platformAudit.id, failed.id))).rejects.toThrow();
    const rows = await listPlatformAudit(owner, { kind: "sign-ins", since: new Date(Date.now() - DAY) }, t.db);
    expect(rows.find((r) => r.summary === "Failed sign-in, wrong password")?.result).toBe("Blocked");
  });

  it("exports a school's tables to a workbook, without secrets; downloads are recorded; it expires", async () => {
    const school = await schoolWithData("export");
    await expect(requestExport(support, { schoolId: school.id, scope: "full" }, t.db)).rejects.toThrow(InputError);
    const asked = await requestExport(owner, { schoolId: school.id, scope: "full" }, t.db);
    const now = new Date();
    expect(await prepareNextExport(now, t.db)).toBe(asked.id);
    const [row] = await t.db.select().from(platformExports).where(eq(platformExports.id, asked.id));
    expect(row.error).toBeNull();
    expect(row.status).toBe("ready");
    const file = await downloadExport(owner, asked.id, now, t.db);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(file.bytes as unknown as ArrayBuffer);
    const names = book.worksheets.map((w) => w.name);
    expect(names).toContain("pupils");
    expect(names).toContain("invoices");
    expect(names).not.toContain("user_passwords");
    expect(names).not.toContain("sessions");
    const sheet = book.getWorksheet("pupils")!;
    const header = (sheet.getRow(1).values as unknown[]).filter(Boolean);
    expect(header).toContain("first_name");
    expect(header).not.toContain("photo");
    expect(sheet.rowCount).toBe(2);
    expect(JSON.stringify(sheet.getRow(2).values)).toContain("Obi-export");
    expect((book.getWorksheet("families")!.getRow(1).values as unknown[]).filter(Boolean)).not.toContain("qr_token");
    // Another school's rows never appear.
    await schoolWithData("other");
    expect(JSON.stringify(book.getWorksheet("pupils")!.getSheetValues())).not.toContain("Obi-other");
    const audit = await t.db.select().from(platformAudit).where(eq(platformAudit.action, "export.downloaded"));
    expect(audit).toHaveLength(1);
    // Kept 7 days.
    const later = new Date(now.getTime() + 8 * DAY);
    expect(await clearExpiredExports(later, t.db)).toBe(1);
    expect((await listExports(owner, later, t.db)).find((e) => e.id === asked.id)?.state).toBe("expired");
    await expect(downloadExport(owner, asked.id, later, t.db)).rejects.toThrow(InputError);
    expect(exportState({ status: "ready", expiresAt: new Date(0), isFinal: true }, later)).toBe("ready");
  });

  it("erasure: written request, final export, 14-day hold, then everything of the school is gone; the audit keeps the fact", async () => {
    const school = await schoolWithData("riverside");
    const keep = await schoolWithData("stays");
    await requestExport(owner, { schoolId: school.id, scope: "pupils" }, t.db); // an audit entry for the school
    const start = new Date("2027-03-01T09:00:00Z");
    const input = { schoolId: school.id, signedBy: "Mrs A. Bello, Director", signedOn: "25/02/2027", letterName: "letter.pdf", letter: PDF };
    await expect(startErasure(support, input, start, t.db)).rejects.toThrow(InputError);
    await expect(startErasure(owner, { ...input, letter: Buffer.from("not a letter") }, start, t.db)).rejects.toThrow("PDF, JPG or PNG");
    const erasure = await startErasure(owner, input, start, t.db);
    expect(erasure.holdEndsOn).toBe("2027-03-15");
    await expect(startErasure(owner, input, start, t.db)).rejects.toThrow("already has an erasure request");
    // Locked: the final export is not made yet, and the hold has not ended.
    const after = new Date("2027-03-16T09:00:00Z");
    await expect(eraseSchool(owner, erasure.id, "School riverside", after, t.db)).rejects.toThrow("final export is not ready");
    while (await prepareNextExport(new Date("2027-03-01T10:00:00Z"), t.db)); // the pupils export, then the final one
    expect((await getErasure(owner, erasure.id, t.db))!.finalExportReadyAt).not.toBeNull();
    await expect(eraseSchool(owner, erasure.id, "School riverside", new Date("2027-03-14T09:00:00Z"), t.db)).rejects.toThrow("hold period ends");
    await expect(eraseSchool(owner, erasure.id, "Riverside", after, t.db)).rejects.toThrow("Type the school's name");
    await expect(eraseSchool(support, erasure.id, "School riverside", after, t.db)).rejects.toThrow(InputError);
    expect(Object.keys(await rowsOfSchool(school.id, t.db)).length).toBeGreaterThan(5);

    const done = await eraseSchool(owner, erasure.id, "school riverside", after, t.db);
    expect(done.certificate).toBe("ERA-2027-0001");
    expect(done.backupsClearOn).toBe("2027-04-15");
    expect(done.rowsDeleted).toBeGreaterThan(5);
    // Gone from every table in the database (so from every backup made from now on).
    expect(await rowsOfSchool(school.id, t.db)).toEqual({});
    expect(await t.db.select().from(schools).where(eq(schools.id, school.id))).toHaveLength(0);
    const leftover = (await t.db.execute(sql`select count(*)::int as n from pupils where last_name = 'Obi-riverside'`)) as unknown as { n: number }[];
    expect(leftover[0].n).toBe(0);
    // The audit keeps only the fact.
    const entries = await t.db.select().from(platformAudit);
    expect(entries.filter((e) => e.schoolName === "School riverside" && e.action !== "erasure.completed")).toHaveLength(0);
    const fact = entries.find((e) => e.action === "erasure.completed")!;
    expect(fact.schoolId).toBeNull();
    expect(fact.summary).toContain("School riverside");
    const [record] = await t.db.select().from(platformErasures).where(eq(platformErasures.id, erasure.id));
    expect(record).toMatchObject({ status: "erased", schoolId: null, letter: null, certificateNumber: "ERA-2027-0001" });
    // The other school is untouched.
    expect(Object.keys(await rowsOfSchool(keep.id, t.db)).length).toBeGreaterThan(5);
  });

  it("erasure can be cancelled during the hold; nothing is deleted", async () => {
    const school = await schoolWithData("cancel");
    const start = new Date("2027-04-01T09:00:00Z");
    const erasure = await startErasure(owner, { schoolId: school.id, signedBy: "Director", signedOn: "30/03/2027", letterName: "l.pdf", letter: PDF }, start, t.db);
    await expect(cancelErasure(owner, erasure.id, "", start, t.db)).rejects.toThrow(InputError);
    await cancelErasure(owner, erasure.id, "The Director withdrew the request", start, t.db);
    await expect(eraseSchool(owner, erasure.id, "School cancel", new Date("2027-05-01T09:00:00Z"), t.db)).rejects.toThrow("Only a request in progress");
    const [finalExport] = await t.db.select().from(platformExports).where(eq(platformExports.id, erasure.exportId!));
    expect(finalExport.isFinal).toBe(false);
    expect(Object.keys(await rowsOfSchool(school.id, t.db)).length).toBeGreaterThan(5);
  });
});
