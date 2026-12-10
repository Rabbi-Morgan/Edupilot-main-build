// npm run restore -- <backup file> <target database URL>
// Restores an encrypted backup into an EMPTY database, then checks every table's row count
// against the .counts.json made with the backup. Refuses a database that already has tables,
// so it can never overwrite live data. To restore production: create a new empty database,
// restore into it, check it, then point DATABASE_URL at it (docs/operations/go-live.md).
// Needs BACKUP_PASSPHRASE and pg_restore (PostgreSQL 17 or newer).
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { decrypt, loadEnv, passphrase, run, tableCounts } from "./lib.mjs";

export async function restore(file, targetUrl) {
  const pass = passphrase();
  const sql = postgres(targetUrl, { max: 1, onnotice: () => {} });
  try {
    const [{ n }] = await sql`select count(*)::int as n from information_schema.tables where table_schema in ('public', 'drizzle')`;
    if (n > 0) throw new Error("The target database is not empty. Restore only into a new, empty database.");
    // The dump creates the public schema itself; a new database already has an empty one.
    await sql`drop schema if exists public`;
    // The policies name the app's restricted role; it must exist before they are restored.
    // (sql.unsafe: a DO block cannot go through the tagged template.)
    // Supabase's own roles appear in the grants too; on a plain PostgreSQL they are made empty.
    for (const role of ["edupilot_app", "anon", "authenticated", "service_role"]) {
      await sql.unsafe(`do $$ begin if not exists (select 1 from pg_roles where rolname = '${role}') then create role ${role} nologin; end if; end $$`);
    }
  } finally {
    await sql.end();
  }
  // pg_restore needs a file to pick entries from. It is decrypted only into a private temporary
  // folder and deleted straight after.
  const folder = mkdtempSync(join(tmpdir(), "edupilot-restore-"));
  try {
    const dumpFile = join(folder, "dump");
    writeFileSync(dumpFile, decrypt(readFileSync(file), pass), { mode: 0o600 });
    // Leave out "DEFAULT ACL" entries: they belong to Supabase's admin role, which no other
    // user may change. Tables, data, policies and the app's grants are all restored.
    const list = (await run("pg_restore", ["--list", dumpFile])).toString();
    const listFile = join(folder, "list");
    writeFileSync(listFile, list.split("\n").filter((line) => !line.includes(" DEFAULT ACL ")).join("\n"));
    const database = decodeURIComponent(new URL(targetUrl).pathname.slice(1));
    await run("pg_restore", ["--no-owner", "--exit-on-error", `--use-list=${listFile}`, `--dbname=${database}`, dumpFile], { databaseUrl: targetUrl });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// Compares restored row counts with the counts saved at backup time.
export async function verify(file, targetUrl) {
  const expected = existsSync(`${file}.counts.json`) ? JSON.parse(readFileSync(`${file}.counts.json`, "utf8")).counts : null;
  const actual = await tableCounts(targetUrl);
  const problems = [];
  if (expected) {
    for (const [table, n] of Object.entries(expected)) {
      if (!(table in actual)) problems.push(`${table}: missing`);
      else if (actual[table] !== n) problems.push(`${table}: ${actual[table]} rows, expected ${n}`);
    }
  }
  return { tables: Object.keys(actual).length, rows: Object.values(actual).reduce((a, b) => a + b, 0), problems, checked: Boolean(expected) };
}

// Run directly (not when imported by restore-drill.mjs).
if (process.argv[1]?.endsWith("restore.mjs")) {
  loadEnv();
  const [file, targetUrl] = process.argv.slice(2);
  if (!file || !targetUrl) {
    console.error("Usage: npm run restore -- <backup file> <target database URL>");
    process.exit(1);
  }
  try {
    const started = Date.now();
    await restore(file, targetUrl);
    const result = await verify(file, targetUrl);
    console.log(`Restored ${result.tables} tables, ${result.rows} rows in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
    if (!result.checked) console.log("No .counts.json next to the file: row counts not checked.");
    if (result.problems.length) {
      console.error(`Row counts differ:\n  ${result.problems.join("\n  ")}`);
      process.exit(1);
    }
    console.log("Every table matches the backup's row counts.");
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
