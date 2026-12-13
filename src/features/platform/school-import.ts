// Import schools (Figma P01.9): many schools from one XLSX or CSV file, checked row by row first.
// Each valid row becomes a school exactly as Add school makes it (addSchool, one transaction per
// school), without a licence: licences for imported schools are added later (S24).
import { inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { schools } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { assertOwnerRole, type Owner } from "./accounts";
import { addSchool, checkAdminStep, checkSchoolStep, LEVELS, type AdminStep, type SchoolStep } from "./schools";
import { headerKey, xlsxFile } from "./spreadsheet";

export const MAX_SCHOOL_ROWS = 200;

// Columns: school_name, id_prefix, web_address, level, administrator_email, and administrator_name (optional).
const REQUIRED = ["school_name", "id_prefix", "web_address", "level", "administrator_email"] as const;

export type SchoolImportRow = {
  row: number;
  name: string;
  slug: string;
  adminEmail: string;
  // Empty when the row is valid.
  problems: string[];
  ready?: { school: SchoolStep; admin: AdminStep };
};

// "lakeview.edu-pilot.net" or "https://lakeview.edu-pilot.net/" → "lakeview" (any domain).
function slugFrom(webAddress: string): string {
  return webAddress
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\..*$/, "");
}

// Checks every row; nothing is saved. Run again just before importing, so the check is current.
export async function checkSchoolFile(owner: Owner, table: string[][], db: Db = getDb()): Promise<SchoolImportRow[]> {
  assertOwnerRole(owner);
  if (table.length < 2) throw new InputError("The file has no school rows under the heading row.");
  const header = table[0].map(headerKey);
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) throw new InputError(`The file is missing these columns: ${missing.join(", ")}. Start from the template.`);
  const body = table.slice(1);
  if (body.length > MAX_SCHOOL_ROWS) throw new InputError(`Up to ${MAX_SCHOOL_ROWS} schools in one file.`);

  const slugs = body.map((cells) => slugFrom(cells[header.indexOf("web_address")] ?? ""));
  // CROSS-SCHOOL ACCESS: platform console (which web addresses are already used).
  const taken = new Set(
    slugs.length ? (await db.select({ slug: schools.slug }).from(schools).where(inArray(schools.slug, slugs))).map((r) => r.slug) : [],
  );
  const seen = new Set<string>();

  return body.map((cells, i) => {
    const get = (c: string) => (header.includes(c) ? (cells[header.indexOf(c)] ?? "").trim() : "");
    const slug = slugs[i];
    const problems: string[] = [];
    const level = LEVELS.find((l) => l.toLowerCase() === get("level").toLowerCase()) ?? "";
    let school: SchoolStep | undefined;
    let admin: AdminStep | undefined;
    try {
      school = checkSchoolStep({ name: get("school_name"), idPrefix: get("id_prefix"), slug, level, pupilsExpected: "", town: "", phone: "" });
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      problems.push(level ? error.message : `Level must be one of: ${LEVELS.join(", ")}.`);
    }
    if (taken.has(slug) || seen.has(slug)) problems.push("Duplicate web address");
    seen.add(slug);
    // No name column, or an empty cell: the account is called "Administrator" until they change it.
    const [firstName, ...rest] = (get("administrator_name") || "School Administrator").split(" ");
    try {
      admin = checkAdminStep({ firstName, lastName: rest.join(" ") || "Administrator", email: get("administrator_email"), phone: "", username: "" });
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      problems.push(/email/i.test(error.message) ? "Bad email" : error.message);
    }
    return {
      row: i + 2,
      name: get("school_name"),
      slug,
      adminEmail: get("administrator_email"),
      problems,
      ready: problems.length === 0 && school && admin ? { school, admin } : undefined,
    };
  });
}

// Imports the valid rows, one school at a time. A school that fails (for example its web address
// was taken a moment ago) is reported and the others carry on.
export async function importSchools(owner: Owner, rows: SchoolImportRow[], db: Db = getDb()): Promise<{ added: string[]; failed: { name: string; problem: string }[] }> {
  assertOwnerRole(owner);
  const added: string[] = [];
  const failed: { name: string; problem: string }[] = [];
  for (const row of rows) {
    if (!row.ready) continue;
    try {
      await addSchool(owner, { school: row.ready.school, licence: null, admin: row.ready.admin }, db);
      added.push(row.ready.school.name);
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      failed.push({ name: row.name, problem: error.message });
    }
  }
  return { added, failed };
}

export async function schoolTemplate(): Promise<Buffer> {
  return xlsxFile("Schools", [
    ["School name", "ID prefix", "Web address", "Level", "Administrator email", "Administrator name"],
    ["Lakeview Primary", "LVP", "lakeview.edu-pilot.net", "Primary", "head@lakeview.sch.ng", "Funmi Adeyemi"],
  ]);
}
