// Reads an uploaded XLSX or CSV file into rows of text, for the console's two imports (Add school
// step 4, Figma P01.4, and Import schools, P01.9). XLSX through exceljs (docs/DECISIONS.md); only
// the first sheet is read. Also writes the XLSX template for Import schools.
import ExcelJS from "exceljs";
import { parseCsv } from "@/lib/csv";
import { InputError } from "@/lib/input-error";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

// A cell as the person sees it: dates as DD/MM/YYYY (parseDate reads that), links and rich text
// as their text, formulas as their result.
function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    const d = value;
    return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
  }
  if (typeof value === "object") {
    if ("richText" in value) return value.richText.map((r) => r.text).join("");
    if ("text" in value) return String(value.text);
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("error" in value) return "";
  }
  return String(value);
}

export async function readTable(fileName: string, bytes: Buffer): Promise<string[][]> {
  if (bytes.length === 0) throw new InputError("The file is empty.");
  if (bytes.length > MAX_FILE_BYTES) throw new InputError("The file is larger than 10 MB. Split it into smaller files.");
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) return parseCsv(bytes.toString("utf8").replace(/^﻿/, ""));
  if (!lower.endsWith(".xlsx")) throw new InputError("Choose an XLSX or CSV file.");

  const book = new ExcelJS.Workbook();
  try {
    // exceljs's types expect an older Buffer type; the bytes are the same.
    await book.xlsx.load(bytes as unknown as ArrayBuffer);
  } catch {
    throw new InputError("This file could not be read as an Excel workbook. Save it as XLSX or CSV and try again.");
  }
  const sheet = book.worksheets[0];
  if (!sheet) throw new InputError("The workbook has no sheets.");
  const rows: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    for (let i = 1; i <= sheet.columnCount; i++) cells.push(cellText(row.getCell(i).value).trim());
    rows.push(cells);
  });
  return rows.filter((r) => r.some((c) => c !== ""));
}

// Header names as the importers compare them: "School name" → "school_name".
export function headerKey(text: string): string {
  return text.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

export async function xlsxFile(sheetName: string, rows: string[][]): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(sheetName);
  for (const row of rows) sheet.addRow(row);
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((c) => (c.width = 24));
  return Buffer.from(await book.xlsx.writeBuffer());
}
