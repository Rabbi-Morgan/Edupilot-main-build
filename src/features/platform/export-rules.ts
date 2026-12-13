// S25 export rules with no database: which tables and columns each export scope holds. A school
// owns its data, so the full export is every school table the school's own role can read, less
// what only works inside Edupilot: passwords and their hashes, sign-in links and tokens, and the
// school's encrypted provider keys. Files (photos, logos, signatures, letters) are left out: the
// workbook holds text; the school can download its photos from the app.
import type { ExportScope } from "@/db/schema";

export const EXPORT_SCOPES: { key: ExportScope; label: string }[] = [
  { key: "full", label: "Full school export" },
  { key: "pupils", label: "Pupils and guardians" },
  { key: "results", label: "Results, past terms" },
];
export const EXPORT_DAYS = 7;
// Excel's limit is 1,048,576 rows a sheet: bigger tables continue on "name (2)".
export const ROWS_PER_SHEET = 1_000_000;

// Never exported: they hold secrets or only make sense inside Edupilot.
export const NEVER_TABLES = new Set(["user_passwords", "sessions", "account_links", "sign_in_tokens", "messaging_channels"]);

const SCOPE_TABLES: Record<Exclude<ExportScope, "full">, string[]> = {
  pupils: ["pupils", "families", "guardians", "classes", "class_arms"],
  results: [
    "pupils",
    "classes",
    "class_arms",
    "subjects",
    "academic_sessions",
    "terms",
    "grade_bands",
    "result_sheets",
    "subject_results",
    "pupil_comments",
    "class_approvals",
    "history_results",
    "result_history",
    "mock_results",
  ],
};

export function scopeLabel(scope: string): string {
  return EXPORT_SCOPES.find((s) => s.key === scope)?.label ?? scope;
}

export function tablesFor(scope: ExportScope, available: string[]): string[] {
  const allowed = available.filter((t) => !NEVER_TABLES.has(t));
  if (scope === "full") return [...allowed].sort();
  const wanted = SCOPE_TABLES[scope];
  return wanted.filter((t) => allowed.includes(t));
}

// Columns left out of every sheet: secrets and links that unlock something.
export function keepColumn(name: string, dataType: string): boolean {
  if (dataType === "bytea") return false;
  return !/(hash|token|secret|password|encrypted)/i.test(name);
}

// A cell as text a spreadsheet shows plainly.
export function cellValue(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

// "wakefield-full-2026-12-13.xlsx"
export function exportFileName(slug: string, scope: ExportScope, day: string): string {
  return `${slug}-${scope}-${day}.xlsx`;
}
