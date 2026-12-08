// Pupil import from a CSV file (Figma A05.3: Upload file → Check rows → Confirm).
// Every row is checked first; a bad row is reported with its row number and problem and
// is never silently dropped. Pupils whose guardian has the same phone number join one
// family (one family QR). Only CSV: Excel can "Save as CSV" (owner's choice, S3).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classArms, classes, families, guardians, pupilSubjects, pupils, subjects } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { parseCsv, toCsv } from "@/lib/csv";
import { parseDate, todayIso } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { isValidPhone, normalizePhone } from "@/lib/phone";
import { familyNameFor, newQrToken } from "./families";
import { admissionNumberIssuer } from "./school-id";

export const MAX_IMPORT_ROWS = 2000;

// The template's columns. Required ones are marked in the template's example row.
export const IMPORT_COLUMNS = [
  "admission_number",
  "first_name",
  "last_name",
  "date_of_birth",
  "gender",
  "class",
  "arm",
  "admission_date",
  "home_address",
  "guardian_name",
  "guardian_relationship",
  "guardian_phone",
  "guardian_email",
  "guardian2_name",
  "guardian2_relationship",
  "guardian2_phone",
  "guardian2_email",
] as const;
type Column = (typeof IMPORT_COLUMNS)[number];

export function importTemplateCsv(): string {
  return toCsv([
    [...IMPORT_COLUMNS],
    [
      "",
      "Amina",
      "Okafor",
      "14/03/2017",
      "Female",
      "Primary 4",
      "A",
      "12/09/2022",
      "7 Awolowo Road, Ikoyi, Lagos",
      "Mrs Adaeze Okafor",
      "Mother",
      "0803 555 0142",
      "adaeze@example.com",
      "Mr Emeka Okafor",
      "Father",
      "0803 555 0177",
      "",
    ],
  ]);
}

type Guardian = { fullName: string; relationship: string; phone: string; email: string };

export type ReadyRow = {
  row: number;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: "female" | "male";
  classArmId: string;
  level: string;
  admissionDate: string;
  homeAddress: string;
  guardians: Guardian[];
};

export type Problem = { row: number; pupil: string; problem: string };

export type ImportCheck = {
  total: number;
  ready: ReadyRow[];
  problems: Problem[];
  duplicates: Problem[];
  // The bad rows as CSV with a "problem" column, to fix and upload again.
  errorReport: string;
};

function readGender(value: string): "female" | "male" | null {
  const v = value.trim().toLowerCase();
  if (v === "f" || v === "female" || v === "girl") return "female";
  if (v === "m" || v === "male" || v === "boy") return "male";
  return null;
}

function readGuardian(get: (c: Column) => string, prefix: "guardian" | "guardian2"): Guardian | string | null {
  const fullName = get(`${prefix}_name`);
  const rawPhone = get(`${prefix}_phone`);
  const email = get(`${prefix}_email`);
  const label = prefix === "guardian" ? "Guardian" : "Second guardian";
  if (!fullName && !rawPhone && !email) return null;
  if (!fullName) return `${label} name missing`;
  const phone = normalizePhone(rawPhone);
  if (!rawPhone) return `${label} phone missing`;
  if (!isValidPhone(phone)) return `${label} phone invalid`;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return `${label} email invalid`;
  return { fullName, relationship: get(`${prefix}_relationship`), phone, email };
}

// Reads and checks the whole file against the school's classes and existing pupils.
async function checkRows(tx: TenantTx, text: string): Promise<ImportCheck> {
  const table = parseCsv(text);
  if (table.length === 0) throw new InputError("The file is empty.");
  const header = table[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const missing = (["first_name", "last_name", "date_of_birth", "gender", "class", "arm", "guardian_name", "guardian_phone"] as const).filter(
    (c) => !header.includes(c),
  );
  if (missing.length) {
    throw new InputError(`The file is missing these columns: ${missing.join(", ")}. Start from the template.`);
  }
  const body = table.slice(1);
  if (body.length > MAX_IMPORT_ROWS) throw new InputError(`Up to ${MAX_IMPORT_ROWS} rows at a time. Split the file.`);

  const arms = await tx
    .select({ id: classArms.id, arm: classArms.name, className: classes.name, level: classes.level })
    .from(classArms)
    .innerJoin(classes, eq(classes.id, classArms.classId));
  const existing = await tx
    .select({ admissionNumber: pupils.admissionNumber, firstName: pupils.firstName, lastName: pupils.lastName, dateOfBirth: pupils.dateOfBirth })
    .from(pupils);
  const usedNumbers = new Set(existing.map((p) => p.admissionNumber.toLowerCase()));
  const samePupil = (first: string, last: string, dob: string) => `${first.toLowerCase()}|${last.toLowerCase()}|${dob}`;
  const knownPupils = new Set(existing.map((p) => samePupil(p.firstName, p.lastName, p.dateOfBirth)));

  const ready: ReadyRow[] = [];
  const problems: Problem[] = [];
  const duplicates: Problem[] = [];
  const badLines: string[][] = [];

  body.forEach((cells, index) => {
    // Row numbers as the spreadsheet shows them: the header is row 1.
    const row = index + 2;
    const get = (c: Column) => {
      const i = header.indexOf(c);
      return i === -1 ? "" : (cells[i] ?? "").trim();
    };
    const firstName = get("first_name");
    const lastName = get("last_name");
    const pupil = `${firstName} ${lastName}`.trim() || "(no name)";
    const fail = (problem: string) => {
      problems.push({ row, pupil, problem });
      badLines.push([String(row), ...cells, problem]);
    };

    if (!firstName || !lastName) return fail("First or last name missing");
    const dateOfBirth = get("date_of_birth") ? parseDate(get("date_of_birth")) : null;
    if (!get("date_of_birth")) return fail("Date of birth missing");
    if (!dateOfBirth) return fail(`Date of birth not understood: ${get("date_of_birth")}`);
    const gender = readGender(get("gender"));
    if (!gender) return fail("Gender must be Female or Male");
    const className = get("class");
    const armName = get("arm");
    const arm = arms.find(
      (a) => a.className.toLowerCase() === className.toLowerCase() && a.arm.toLowerCase() === armName.toLowerCase(),
    );
    if (!arm) {
      const classExists = arms.some((a) => a.className.toLowerCase() === className.toLowerCase());
      return fail(classExists ? `Arm not found: ${className} ${armName}` : `Class not found: ${className || "(empty)"}`);
    }
    const admissionDate = get("admission_date") ? parseDate(get("admission_date")) : todayIso();
    if (!admissionDate) return fail(`Admission date not understood: ${get("admission_date")}`);
    const first = readGuardian(get, "guardian");
    if (first === null) return fail("Guardian name and phone missing");
    if (typeof first === "string") return fail(first);
    const second = readGuardian(get, "guardian2");
    if (typeof second === "string") return fail(second);

    const key = samePupil(firstName, lastName, dateOfBirth);
    if (knownPupils.has(key)) {
      duplicates.push({ row, pupil, problem: "Already in the school (same name and date of birth)" });
      return;
    }
    const admissionNumber = get("admission_number");
    if (admissionNumber && usedNumbers.has(admissionNumber.toLowerCase())) return fail("Admission number already used");

    knownPupils.add(key);
    if (admissionNumber) usedNumbers.add(admissionNumber.toLowerCase());
    ready.push({
      row,
      admissionNumber,
      firstName,
      lastName,
      dateOfBirth,
      gender,
      classArmId: arm.id,
      level: arm.level,
      admissionDate,
      homeAddress: get("home_address"),
      guardians: second && second.phone !== first.phone ? [first, second] : [first],
    });
  });

  const errorReport = badLines.length ? toCsv([["row", ...table[0], "problem"], ...badLines]) : "";
  return { total: body.length, ready, problems, duplicates, errorReport };
}

// Step 2, "Check rows": nothing is saved.
export async function checkImport(actor: Actor, text: string, db: Db = getDb()) {
  assertCan(actor, "pupils.edit");
  const result = await withSchool(actor.schoolId, (tx) => checkRows(tx, text), db);
  return { total: result.total, readyCount: result.ready.length, problems: result.problems, duplicates: result.duplicates, errorReport: result.errorReport };
}

// Step 3, "Import N ready rows": checks again (the data may have changed since), then saves
// every ready row in one transaction. Bad rows are skipped and reported back.
export async function runImport(actor: Actor, text: string, fileName: string, db: Db = getDb()) {
  assertCan(actor, "pupils.edit");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const check = await checkRows(tx, text);
      if (check.ready.length === 0) throw new InputError("No rows are ready to import. Fix the problems and upload again.");

      const issuer = await admissionNumberIssuer(tx);
      check.ready.forEach((r) => r.admissionNumber && issuer.noteUsed(r.admissionNumber));

      // Families: an existing guardian's phone joins that family; otherwise one new family
      // per primary guardian phone in the file.
      const known = await tx.select({ phone: guardians.phone, familyId: guardians.familyId }).from(guardians);
      const familyByPhone = new Map(known.map((g) => [g.phone, g.familyId]));
      const newFamilies: (typeof families.$inferInsert)[] = [];
      const newGuardians: (typeof guardians.$inferInsert)[] = [];
      const newPupils: (typeof pupils.$inferInsert)[] = [];

      for (const r of check.ready) {
        const [primary, ...others] = r.guardians;
        let familyId = familyByPhone.get(primary.phone);
        if (!familyId) {
          familyId = randomUUID();
          newFamilies.push({ id: familyId, schoolId: actor.schoolId, name: familyNameFor(primary.fullName), qrToken: newQrToken() });
          newGuardians.push({ schoolId: actor.schoolId, familyId, ...primary, isPrimary: true });
          familyByPhone.set(primary.phone, familyId);
        }
        for (const g of others) {
          if (!familyByPhone.has(g.phone)) {
            newGuardians.push({ schoolId: actor.schoolId, familyId, ...g, isPrimary: false });
            familyByPhone.set(g.phone, familyId);
          }
        }
        newPupils.push({
          id: randomUUID(),
          schoolId: actor.schoolId,
          admissionNumber: r.admissionNumber || issuer.next(r.admissionDate),
          firstName: r.firstName,
          lastName: r.lastName,
          dateOfBirth: r.dateOfBirth,
          gender: r.gender,
          classArmId: r.classArmId,
          admissionDate: r.admissionDate,
          homeAddress: r.homeAddress,
          familyId,
        });
      }

      // Big inserts in chunks keep each statement a sensible size.
      const chunks = <T,>(items: T[], size = 500) =>
        Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
      for (const part of chunks(newFamilies)) await tx.insert(families).values(part);
      for (const part of chunks(newGuardians)) await tx.insert(guardians).values(part);
      for (const part of chunks(newPupils)) await tx.insert(pupils).values(part);

      // Every subject of each pupil's level.
      const allSubjects = await tx.select({ id: subjects.id, level: subjects.level }).from(subjects);
      const links = newPupils.flatMap((p, i) =>
        allSubjects.filter((s) => s.level === check.ready[i].level).map((s) => ({ schoolId: actor.schoolId, pupilId: p.id!, subjectId: s.id })),
      );
      for (const part of chunks(links, 1000)) await tx.insert(pupilSubjects).values(part);

      await auditAs(tx, actor, {
        action: "pupils.imported",
        summary: `Imported ${newPupils.length} pupils from ${fileName || "a CSV file"}`,
        recordType: "import",
        recordLabel: fileName,
        newValue: {
          imported: newPupils.length,
          newFamilies: newFamilies.length,
          problems: check.problems.length,
          duplicates: check.duplicates.length,
        },
      });
      return {
        imported: newPupils.length,
        newFamilies: newFamilies.length,
        problems: check.problems,
        duplicates: check.duplicates,
        errorReport: check.errorReport,
      };
    },
    db,
  );
}
