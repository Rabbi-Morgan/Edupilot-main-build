// npm run backup -- [folder]
// Makes an encrypted backup of the database in DATABASE_URL (or BACKUP_DATABASE_URL):
//   <folder>/edupilot-<UTC time>.backup        the encrypted pg_dump
//   <folder>/edupilot-<UTC time>.backup.counts.json   row counts, to check a restore
// Needs BACKUP_PASSPHRASE and pg_dump (PostgreSQL 17 or newer). The scheduled GitHub job
// (.github/workflows/backup.yml) runs this every hour of the school day and every night.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DUMP_ARGS, encrypt, loadEnv, passphrase, run, tableCounts } from "./lib.mjs";

loadEnv();
const databaseUrl = process.env.BACKUP_DATABASE_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("Missing DATABASE_URL (or BACKUP_DATABASE_URL).");
  process.exit(1);
}
const folder = process.argv[2] ?? "backups";

try {
  const pass = passphrase();
  const started = Date.now();
  const counts = await tableCounts(databaseUrl);
  const dump = await run("pg_dump", DUMP_ARGS, { databaseUrl });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + "Z";
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `edupilot-${stamp}.backup`);
  writeFileSync(file, encrypt(dump, pass));
  writeFileSync(`${file}.counts.json`, JSON.stringify({ madeAt: new Date().toISOString(), counts }, null, 2));
  const rows = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(`Backup written: ${file}`);
  console.log(`${Object.keys(counts).length} tables, ${rows} rows, ${(dump.length / 1024 / 1024).toFixed(1)} MB, ${((Date.now() - started) / 1000).toFixed(1)} s`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
