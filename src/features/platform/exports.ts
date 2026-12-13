// S25 school data exports (Figma P06 "Export requests"). The Owner asks for an export; the tick
// makes the workbook (one sheet per table, through exceljs, already used for imports) and keeps it
// 7 days. Downloads are recorded in the platform audit. A final export for an erasure (step 2) is
// kept until the erasure, which deletes it with the school.
//
// CENTRAL PLATFORM DATA: platform_exports, on the owner connection. The school's own tables are
// read only inside withSchool, so its row-level security decides what is in the file.
import { PassThrough } from "node:stream";
import ExcelJS from "exceljs";
import { and, asc, desc, eq, lte, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { platformErasures, platformExports, schools, type ExportScope } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { InputError } from "@/lib/input-error";
import { assertOwnerRole, type Owner } from "./accounts";
import { recordPlatformAudit } from "./audit";
import { cellValue, EXPORT_DAYS, EXPORT_SCOPES, exportFileName, keepColumn, ROWS_PER_SHEET, scopeLabel, tablesFor } from "./export-rules";

const PAGE = 20_000;
const AUTOMATIC = { id: null, fullName: "Edupilot (automatic)" };

export type ExportState = "preparing" | "ready" | "failed" | "expired";

export function exportState(row: { status: string; expiresAt: Date | null; isFinal: boolean; file?: unknown }, now: Date): ExportState {
  if (row.status === "preparing") return "preparing";
  if (row.status === "failed") return "failed";
  if (!row.isFinal && row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return "expired";
  return "ready";
}

export async function requestExport(owner: Owner, input: { schoolId: string; scope: string }, db: Db = getDb(), isFinal = false) {
  assertOwnerRole(owner);
  if (!EXPORT_SCOPES.some((s) => s.key === input.scope)) throw new InputError("Choose what to export.");
  return db.transaction(async (tx) => {
    // CROSS-SCHOOL ACCESS: platform console (the school's name).
    const [school] = await tx.select({ id: schools.id, name: schools.name }).from(schools).where(eq(schools.id, input.schoolId));
    if (!school) throw new InputError("Choose a school.");
    const [made] = await tx
      .insert(platformExports)
      .values({ schoolId: school.id, scope: input.scope as ExportScope, isFinal, requestedBy: owner.id, requestedByName: owner.fullName })
      .returning();
    await recordPlatformAudit(tx, {
      owner,
      action: "export.requested",
      summary: `Asked for ${isFinal ? "the final export" : scopeLabel(made.scope).toLowerCase()} of ${school.name}`,
      school,
      newValue: { scope: made.scope, isFinal },
    });
    return made;
  });
}

export async function listExports(_owner: Owner, now = new Date(), db: Db = getDb()) {
  // CROSS-SCHOOL ACCESS: platform console (exports with their school's name; not the files).
  const rows = await db
    .select({
      id: platformExports.id,
      schoolId: platformExports.schoolId,
      school: schools.name,
      scope: platformExports.scope,
      status: platformExports.status,
      isFinal: platformExports.isFinal,
      requestedAt: platformExports.requestedAt,
      requestedByName: platformExports.requestedByName,
      readyAt: platformExports.readyAt,
      expiresAt: platformExports.expiresAt,
      sizeBytes: platformExports.sizeBytes,
      rowCount: platformExports.rowCount,
      error: platformExports.error,
    })
    .from(platformExports)
    .innerJoin(schools, eq(schools.id, platformExports.schoolId))
    .orderBy(desc(platformExports.requestedAt))
    .limit(100);
  return rows.map((r) => ({ ...r, state: exportState(r, now) }));
}

// The workbook for one school: every table in the scope, as the school's own role sees it.
export async function buildWorkbook(schoolId: string, scope: ExportScope, db: Db = getDb()): Promise<{ bytes: Buffer; rows: number }> {
  const out = new PassThrough();
  const chunks: Buffer[] = [];
  out.on("data", (c: Buffer) => chunks.push(c));
  const finished = new Promise<void>((resolve, reject) => {
    out.on("end", resolve);
    out.on("error", reject);
  });
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: false, useSharedStrings: false });
  let total = 0;
  await withSchool(
    schoolId,
    async (tx) => {
      // The school tables its role may read, with their columns (from the catalogue, so the names are safe to quote).
      const columns = (await tx.execute(sql`
        select c.table_name::text as table_name, c.column_name::text as column_name, c.data_type::text as data_type
        from information_schema.columns c
        where c.table_schema = 'public'
          and c.table_name in (select x.table_name from information_schema.columns x where x.table_schema = 'public' and x.column_name = 'school_id')
          -- Inside withSchool the current role is the school app's: only tables it may read.
          and has_table_privilege(format('%I.%I', c.table_schema::text, c.table_name::text), 'SELECT')
        order by c.table_name, c.ordinal_position`)) as unknown as { table_name: string; column_name: string; data_type: string }[];
      const byTable = new Map<string, { name: string; type: string }[]>();
      for (const c of columns) {
        if (!byTable.has(c.table_name)) byTable.set(c.table_name, []);
        byTable.get(c.table_name)!.push({ name: c.column_name, type: c.data_type });
      }
      for (const table of tablesFor(scope, [...byTable.keys()])) {
        const all = byTable.get(table)!;
        const keep = all.filter((c) => keepColumn(c.name, c.type)).map((c) => c.name);
        if (keep.length === 0) continue;
        const hasId = all.some((c) => c.name === "id" && c.type === "uuid");
        const list = sql.raw(keep.map((c) => `"${c}"`).join(", "));
        let sheet = workbook.addWorksheet(table.slice(0, 31));
        sheet.addRow(keep).commit();
        let inSheet = 0;
        let part = 1;
        let last: string | null = null;
        for (;;) {
          const page = (await tx.execute(
            hasId
              ? sql`select ${list}, "id" as "__key" from ${sql.raw(`"${table}"`)} ${last ? sql`where "id" > ${last}` : sql``} order by "id" limit ${PAGE}`
              : sql`select ${list} from ${sql.raw(`"${table}"`)}`,
          )) as unknown as Record<string, unknown>[];
          for (const row of page) {
            if (inSheet >= ROWS_PER_SHEET) {
              sheet.commit();
              part += 1;
              sheet = workbook.addWorksheet(`${table.slice(0, 26)} (${part})`);
              sheet.addRow(keep).commit();
              inSheet = 0;
            }
            sheet.addRow(keep.map((c) => cellValue(row[c]))).commit();
            inSheet += 1;
            total += 1;
          }
          if (!hasId || page.length < PAGE) break;
          last = String(page[page.length - 1].__key);
        }
        sheet.commit();
      }
    },
    db,
  );
  await workbook.commit();
  await finished;
  return { bytes: Buffer.concat(chunks), rows: total };
}

// The tick: makes the oldest waiting export (one a run, so a big school cannot hold up the rest).
export async function prepareNextExport(now = new Date(), db: Db = getDb()): Promise<string | null> {
  const [next] = await db
    .select({ id: platformExports.id, schoolId: platformExports.schoolId, scope: platformExports.scope, isFinal: platformExports.isFinal, slug: schools.slug, name: schools.name })
    .from(platformExports)
    .innerJoin(schools, eq(schools.id, platformExports.schoolId))
    .where(eq(platformExports.status, "preparing"))
    .orderBy(asc(platformExports.requestedAt))
    .limit(1);
  if (!next) return null;
  try {
    const { bytes, rows } = await buildWorkbook(next.schoolId, next.scope, db);
    const day = now.toISOString().slice(0, 10);
    await db.transaction(async (tx) => {
      await tx
        .update(platformExports)
        .set({
          status: "ready",
          readyAt: now,
          expiresAt: new Date(now.getTime() + EXPORT_DAYS * 86_400_000),
          fileName: exportFileName(next.slug, next.isFinal ? "full" : next.scope, day).replace(".xlsx", next.isFinal ? "-final.xlsx" : ".xlsx"),
          file: bytes,
          sizeBytes: bytes.length,
          rowCount: rows,
        })
        .where(and(eq(platformExports.id, next.id), eq(platformExports.status, "preparing")));
      if (next.isFinal) await tx.update(platformErasures).set({ finalExportReadyAt: now }).where(eq(platformErasures.exportId, next.id));
    });
  } catch (error) {
    // Drizzle's message is the query; Postgres's reason is in the cause.
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : null;
    const message = cause ?? (error instanceof Error ? error.message : String(error));
    await db.update(platformExports).set({ status: "failed", error: message.slice(0, 500) }).where(eq(platformExports.id, next.id));
    await recordPlatformAudit(db, { owner: AUTOMATIC, action: "export.failed", summary: `An export could not be made: ${message.slice(0, 200)}`, school: { id: next.schoolId, name: next.name } });
  }
  return next.id;
}

// The file, for the download route. Recorded each time.
export async function downloadExport(owner: Owner, exportId: string, now = new Date(), db: Db = getDb()) {
  assertOwnerRole(owner);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ e: platformExports, school: schools.name })
      .from(platformExports)
      .innerJoin(schools, eq(schools.id, platformExports.schoolId))
      .where(eq(platformExports.id, exportId));
    if (!row || !row.e.file) throw new InputError("That export is not ready.");
    if (exportState(row.e, now) !== "ready") throw new InputError("That export has expired. Request it again.");
    await tx.update(platformExports).set({ downloadedAt: now }).where(eq(platformExports.id, exportId));
    if (row.e.isFinal) await tx.update(platformErasures).set({ finalExportDownloadedAt: now }).where(eq(platformErasures.exportId, exportId));
    await recordPlatformAudit(tx, {
      owner,
      action: "export.downloaded",
      summary: `Downloaded ${row.e.isFinal ? "the final export" : scopeLabel(row.e.scope).toLowerCase()} of ${row.school}`,
      school: { id: row.e.schoolId, name: row.school },
    });
    return { fileName: row.e.fileName ?? "export.xlsx", bytes: row.e.file };
  });
}

// The tick: an expired export's file is removed (the row stays: "Expired", Request again).
export async function clearExpiredExports(now = new Date(), db: Db = getDb()): Promise<number> {
  const gone = await db
    .update(platformExports)
    .set({ file: null })
    .where(and(eq(platformExports.status, "ready"), eq(platformExports.isFinal, false), lte(platformExports.expiresAt, now), sql`${platformExports.file} is not null`))
    .returning({ id: platformExports.id });
  return gone.length;
}
