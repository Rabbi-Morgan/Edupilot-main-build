// Add school step 4 (Figma P01.4): check the school's pupil and parent file before the school
// exists. The new school has no classes yet, so the file is only checked here ("check now, import
// later", owner's choice S19) and kept; the Administrator imports it from Pupils → Import, where
// the full check (classes, existing pupils) runs. Same columns as the pupil import template.
import { IMPORT_COLUMNS, MAX_IMPORT_ROWS } from "@/features/pupils/import";
import { toCsv } from "@/lib/csv";
import { parseDate } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { isValidPhone, normalizePhone } from "@/lib/phone";
import { headerKey } from "./spreadsheet";

// The columns the pupil import cannot do without (pupils/import.ts checkRows).
const REQUIRED = ["first_name", "last_name", "date_of_birth", "gender", "class", "arm", "guardian_name", "guardian_phone"] as const;

export type PupilFileCheck = {
  rowsReady: number;
  rowsToFix: number;
  problems: { row: number; problem: string }[];
  // The file as CSV in the template's column order, ready for Pupils → Import.
  csv: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkPupilFile(table: string[][]): PupilFileCheck {
  if (table.length < 2) throw new InputError("The file has no pupil rows under the heading row.");
  const header = table[0].map(headerKey);
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) throw new InputError(`The file is missing these columns: ${missing.join(", ")}. Start from the template.`);
  const body = table.slice(1);
  if (body.length > MAX_IMPORT_ROWS) throw new InputError(`Up to ${MAX_IMPORT_ROWS} pupils in one file. Split the file.`);

  const problems: { row: number; problem: string }[] = [];
  const numbers = new Set<string>();
  const out: string[][] = [[...IMPORT_COLUMNS]];
  body.forEach((cells, i) => {
    const row = i + 2; // the row number the school sees in its spreadsheet
    const get = (c: string) => (cells[header.indexOf(c)] ?? "").trim();
    out.push(IMPORT_COLUMNS.map((c) => (header.includes(c) ? get(c) : "")));
    const missingValues = REQUIRED.filter((c) => !get(c));
    let problem = missingValues.length ? `${missingValues.join(", ").replace(/_/g, " ")} missing` : "";
    if (!problem && !parseDate(get("date_of_birth"))) problem = "date of birth is not a date";
    if (!problem && !isValidPhone(normalizePhone(get("guardian_phone")))) problem = "guardian phone invalid";
    if (!problem && get("guardian_email") && !EMAIL.test(get("guardian_email"))) problem = "guardian email invalid";
    const number = get("admission_number").toLowerCase();
    if (!problem && number) {
      if (numbers.has(number)) problem = "admission number used twice in the file";
      numbers.add(number);
    }
    if (problem) problems.push({ row, problem });
  });
  return { rowsReady: body.length - problems.length, rowsToFix: problems.length, problems, csv: toCsv(out) };
}
