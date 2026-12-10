// npm run backup:drill
// The restore drill (brief: "restore proven each term"): backs up DATABASE_URL (or
// BACKUP_DATABASE_URL), restores it into a brand-new database on the same server, checks every
// table's row count, then drops that database. Prints a result to copy into
// docs/operations/restore-drills.md. Needs BACKUP_PASSPHRASE, pg_dump and pg_restore, and a
// database user that may create databases.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { DUMP_ARGS, encrypt, loadEnv, passphrase, run, tableCounts } from "./lib.mjs";
import { restore, verify } from "./restore.mjs";

loadEnv();
const sourceUrl = process.env.BACKUP_DATABASE_URL || process.env.DATABASE_URL;
if (!sourceUrl) {
  console.error("Missing DATABASE_URL (or BACKUP_DATABASE_URL).");
  process.exit(1);
}
const name = `edupilot_restore_${Date.now().toString(36)}`;
const admin = postgres(sourceUrl, { max: 1, onnotice: () => {} });
const folder = mkdtempSync(join(tmpdir(), "edupilot-drill-"));
const timings = {};
const time = async (label, work) => {
  const t = Date.now();
  const result = await work();
  timings[label] = ((Date.now() - t) / 1000).toFixed(1) + " s";
  return result;
};

let failed = false;
try {
  const pass = passphrase();
  const file = join(folder, "drill.backup");
  await time("backup", async () => {
    const counts = await tableCounts(sourceUrl);
    const dump = await run("pg_dump", DUMP_ARGS, { databaseUrl: sourceUrl });
    writeFileSync(file, encrypt(dump, pass));
    writeFileSync(`${file}.counts.json`, JSON.stringify({ madeAt: new Date().toISOString(), counts }));
  });
  await admin.unsafe(`create database ${name}`);
  const target = new URL(sourceUrl);
  target.pathname = `/${name}`;
  await time("restore", () => restore(file, target.toString()));
  const result = await time("check", () => verify(file, target.toString()));
  failed = result.problems.length > 0;
  console.log(`\nRestore drill ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC: ${failed ? "FAILED" : "passed"}`);
  console.log(`  ${result.tables} tables, ${result.rows} rows restored into a clean database (${name}, dropped afterwards)`);
  console.log(`  backup ${timings.backup}, restore ${timings.restore}, check ${timings.check}`);
  if (failed) console.log(`  Row counts differ (a write during the backup, or a broken restore):\n    ${result.problems.join("\n    ")}`);
} catch (error) {
  failed = true;
  console.error(`Restore drill FAILED: ${error.message}`);
} finally {
  await admin.unsafe(`drop database if exists ${name} with (force)`).catch(() => {});
  await admin.end();
  rmSync(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
