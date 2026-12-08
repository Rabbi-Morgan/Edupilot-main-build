// Calendar import (plan S5): a CSV from the template, or an .ics file exported from Google
// Calendar, Outlook or Apple Calendar. Same steps as the pupil import: check (nothing saved),
// then import the ready rows. A PDF calendar is typed once into the CSV template.
// Imported events follow the approval rule: an approver's import is approved, anyone else's
// waits in the Approval queue.
import { getDb, type Db } from "@/db/client";
import { calendarEvents } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { LEVELS } from "@/features/setup/levels";
import { parseCsv, toCsv } from "@/lib/csv";
import { InputError } from "@/lib/input-error";
import { insertEvents } from "./events";
import { parseIcs } from "./ics";
import { cleanEvent, type CleanEvent } from "./input";
import { typeFromText } from "./types";

export const MAX_EVENTS = 1000;

export const CALENDAR_COLUMNS = [
  "title",
  "type",
  "start_date",
  "end_date",
  "start_time",
  "end_time",
  "place",
  "who_sees",
  "levels",
  "notes",
] as const;
type Column = (typeof CALENDAR_COLUMNS)[number];

// A filled-in first term, so the school sees the format (Nigerian dates, DD/MM/YYYY).
export function calendarTemplateCsv(): string {
  return toCsv([
    [...CALENDAR_COLUMNS],
    ["First term begins", "School event", "14/09/2026", "", "08:00", "", "School hall", "Everyone", "", "Resumption for all pupils"],
    ["Independence Day", "Holiday", "01/10/2026", "", "", "", "", "Everyone", "", "Public holiday"],
    ["Mid-term break", "Holiday", "26/10/2026", "30/10/2026", "", "", "", "Everyone", "", ""],
    ["PTA meeting", "School event", "11/12/2026", "", "10:00", "12:00", "School hall", "Parents", "", ""],
    ["Fee deadline", "Fees", "14/12/2026", "", "", "", "", "Parents", "", "Second term fees due"],
    ["First term exams", "Exam or results", "30/11/2026", "11/12/2026", "", "", "", "Everyone", "Primary; Junior secondary", ""],
    ["Inter-house sports", "Activity", "04/12/2026", "", "09:00", "14:00", "Sports field", "Everyone", "", ""],
    ["Staff briefing", "School event", "02/12/2026", "", "07:30", "", "Staff room", "Staff", "", ""],
  ]);
}

export type ReadyEvent = CleanEvent & { row: number };
export type EventProblem = { row: number; title: string; problem: string };

export type CalendarCheck = {
  format: "csv" | "ics";
  total: number;
  ready: ReadyEvent[];
  problems: EventProblem[];
  duplicates: EventProblem[];
  // CSV only: the bad rows with a "problem" column, to fix and upload again.
  errorReport: string;
  // ICS only: how many repeating events were read as their first date.
  repeating: number;
};

function readAudience(text: string): { forStaff: boolean; forParents: boolean } | null {
  const v = text.trim().toLowerCase();
  if (!v || v === "everyone" || v === "all" || v === "both") return { forStaff: true, forParents: true };
  if (v === "staff" || v === "staff only") return { forStaff: true, forParents: false };
  if (v === "parents" || v === "parents only") return { forStaff: false, forParents: true };
  return null;
}

// "Primary; Junior secondary" or "primary, junior_secondary" → level keys.
function readLevels(text: string): string[] | null {
  const parts = text.split(/[;,]/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  const keys: string[] = [];
  for (const part of parts) {
    const level = LEVELS.find((l) => l.key === part.replace(/\s+/g, "_") || l.label.toLowerCase() === part);
    if (!level) return null;
    keys.push(level.key);
  }
  return keys;
}

function problemOf(error: unknown): string {
  if (error instanceof InputError) return error.message;
  throw error;
}

function readCsv(text: string): { total: number; rows: (ReadyEvent | EventProblem)[]; raw: string[][]; header: string[] } {
  const table = parseCsv(text);
  if (table.length === 0) throw new InputError("The file is empty.");
  const header = table[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const missing = (["title", "type", "start_date"] as const).filter((c) => !header.includes(c));
  if (missing.length) throw new InputError(`The file is missing these columns: ${missing.join(", ")}. Start from the template.`);
  const body = table.slice(1).filter((cells) => cells.some((c) => c.trim()));
  if (body.length > MAX_EVENTS) throw new InputError(`Up to ${MAX_EVENTS} events at a time. Split the file.`);

  const rows = body.map((cells, i): ReadyEvent | EventProblem => {
    // Row numbers as the spreadsheet shows them: the header is row 1.
    const row = i + 2;
    const get = (c: Column) => (cells[header.indexOf(c)] ?? "").trim();
    const title = get("title") || "(no title)";
    const type = typeFromText(get("type"));
    if (!type) return { row, title, problem: `Type not known: ${get("type") || "empty"}` };
    const audience = readAudience(get("who_sees"));
    if (!audience) return { row, title, problem: "Who sees should be Everyone, Staff or Parents" };
    const levels = readLevels(get("levels"));
    if (!levels) return { row, title, problem: `Level not known: ${get("levels")}` };
    try {
      const clean = cleanEvent({
        title: get("title"),
        type,
        startsOn: get("start_date"),
        endsOn: get("end_date"),
        startTime: get("start_time"),
        endTime: get("end_time"),
        place: get("place"),
        notes: get("notes"),
        levels,
        ...audience,
      });
      return { ...clean, row };
    } catch (error) {
      return { row, title, problem: problemOf(error) };
    }
  });
  return { total: body.length, rows, raw: body, header: table[0] };
}

function readIcsFile(text: string): { total: number; rows: (ReadyEvent | EventProblem)[]; repeating: number } {
  let parsed;
  try {
    parsed = parseIcs(text);
  } catch {
    throw new InputError("This is not a calendar (.ics) file.");
  }
  if (parsed.events.length + parsed.problems.length > MAX_EVENTS) {
    throw new InputError(`Up to ${MAX_EVENTS} events at a time. Export a shorter date range.`);
  }
  const rows: (ReadyEvent | EventProblem)[] = parsed.problems.map((p) => ({ row: p.index, title: p.title, problem: p.problem }));
  for (const e of parsed.events) {
    // The other calendar's category, else words in the title ("Mid-term break" → Holiday).
    const type = typeFromText(e.categories) ?? typeFromText(e.summary) ?? "school_event";
    try {
      rows.push({
        ...cleanEvent({
          title: e.summary,
          type,
          startsOn: e.startsOn,
          endsOn: e.endsOn,
          startTime: e.startTime,
          endTime: e.endTime,
          place: e.location,
          notes: e.description,
          forStaff: true,
          forParents: true,
          levels: [],
        }),
        row: e.index,
      });
    } catch (error) {
      rows.push({ row: e.index, title: e.summary || "(no title)", problem: problemOf(error) });
    }
  }
  rows.sort((a, b) => a.row - b.row);
  return { total: parsed.events.length + parsed.problems.length, rows, repeating: parsed.events.filter((e) => e.repeats).length };
}

const keyOf = (title: string, startsOn: string) => `${title.trim().toLowerCase()}|${startsOn}`;

async function checkFile(tx: TenantTx, fileName: string, text: string): Promise<CalendarCheck> {
  const format = fileName.toLowerCase().endsWith(".ics") ? "ics" : "csv";
  const read = format === "ics" ? { ...readIcsFile(text), raw: [], header: [] } : { ...readCsv(text), repeating: 0 };

  // Already in the calendar (same title on the same day), or twice in the file.
  const existing = await tx.select({ title: calendarEvents.title, startsOn: calendarEvents.startsOn }).from(calendarEvents);
  const seen = new Set(existing.map((e) => keyOf(e.title, e.startsOn)));
  const ready: ReadyEvent[] = [];
  const problems: EventProblem[] = [];
  const duplicates: EventProblem[] = [];
  for (const r of read.rows) {
    if ("problem" in r) problems.push(r);
    else if (seen.has(keyOf(r.title, r.startsOn))) duplicates.push({ row: r.row, title: r.title, problem: "Already in the calendar" });
    else {
      seen.add(keyOf(r.title, r.startsOn));
      ready.push(r);
    }
  }

  let errorReport = "";
  if (format === "csv" && problems.length) {
    const bad = new Map(problems.map((p) => [p.row, p.problem]));
    errorReport = toCsv([
      [...read.header, "problem"],
      ...read.raw.flatMap((cells, i) => (bad.has(i + 2) ? [[...cells, bad.get(i + 2)!]] : [])),
    ]);
  }
  return { format, total: read.total, ready, problems, duplicates, errorReport, repeating: read.repeating };
}

// Step 2, "Check events": nothing is saved.
export async function checkCalendarImport(actor: Actor, fileName: string, text: string, db: Db = getDb()) {
  assertCan(actor, "calendar.manage");
  const check = await withSchool(actor.schoolId, (tx) => checkFile(tx, fileName, text), db);
  const { ready, ...rest } = check;
  // A short preview of what will be imported, earliest first.
  const preview = [...ready].sort((a, b) => a.startsOn.localeCompare(b.startsOn)).slice(0, 50);
  return { ...rest, readyCount: ready.length, preview };
}

// Step 3, "Import N events": checks again, then saves every ready event in one transaction.
export async function runCalendarImport(actor: Actor, fileName: string, text: string, db: Db = getDb()) {
  assertCan(actor, "calendar.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const check = await checkFile(tx, fileName, text);
      if (check.ready.length === 0) throw new InputError("No events are ready to import. Fix the problems and upload again.");
      const created = await insertEvents(
        tx,
        actor,
        // The row number was only for the check report.
        check.ready.map((event) => ({ ...event, row: undefined })),
        check.format,
      );
      const approved = created[0]?.status === "approved";
      await auditAs(tx, actor, {
        action: "events.imported",
        summary: `Imported ${created.length} events from ${fileName}${approved ? "" : "; they wait for approval"}${check.problems.length ? ` (${check.problems.length} not imported)` : ""}`,
        recordType: "calendar_import",
        recordLabel: fileName,
        newValue: { imported: created.length, problems: check.problems.length, duplicates: check.duplicates.length, approved },
      });
      return {
        imported: created.length,
        approved,
        problems: check.problems,
        duplicates: check.duplicates,
        errorReport: check.errorReport,
      };
    },
    db,
  );
}
