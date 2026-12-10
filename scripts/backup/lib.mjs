// Shared pieces of the backup, restore and restore-drill scripts (S17). Operator tools, run on
// the owner connection; not app code.
//
// A backup file is a pg_dump of the app's two schemas (public and drizzle), encrypted with
// AES-256-GCM using a key made from BACKUP_PASSPHRASE (Node's crypto; no library, no openssl).
// File layout: "EDUPILOT-BACKUP-1" | salt (16 bytes) | iv (12) | auth tag (16) | encrypted dump.
// Next to it, <file>.counts.json lists every table's row count when the backup was made, so a
// restore can be checked table by table. It holds counts only, no data.
import { spawn } from "node:child_process";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import postgres from "postgres";

export const MAGIC = Buffer.from("EDUPILOT-BACKUP-1");

export function loadEnv() {
  if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
}

export function passphrase() {
  const value = process.env.BACKUP_PASSPHRASE;
  if (!value || value.length < 16) {
    throw new Error("Set BACKUP_PASSPHRASE (at least 16 characters). Keep it in a password manager: without it a backup cannot be read.");
  }
  return value;
}

const keyFrom = (pass, salt) => scryptSync(pass, salt, 32);

export function encrypt(plain, pass) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(pass, salt), iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]);
}

export function decrypt(file, pass) {
  if (!file.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("This is not an Edupilot backup file.");
  let at = MAGIC.length;
  const salt = file.subarray(at, (at += 16));
  const iv = file.subarray(at, (at += 12));
  const tag = file.subarray(at, (at += 16));
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(pass, salt), iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(file.subarray(at)), decipher.final()]);
  } catch {
    throw new Error("Could not decrypt: wrong BACKUP_PASSPHRASE, or the file is damaged.");
  }
}

// Runs a PostgreSQL tool (pg_dump, pg_restore). The connection string goes in an environment
// variable the tool reads, never on the command line where it could be logged.
export function run(tool, args, { input, databaseUrl } = {}) {
  return new Promise((resolve, reject) => {
    const bin = process.env.PG_BIN ? `${process.env.PG_BIN}/${tool}` : tool;
    const child = spawn(bin, args, { env: { ...process.env, ...(databaseUrl ? pgEnv(databaseUrl) : {}) } });
    const out = [];
    let err = "";
    child.stdout.on("data", (d) => out.push(d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => reject(new Error(`Could not start ${tool}: ${e.message}. Install the PostgreSQL client tools (version 17 or newer) or set PG_BIN.`)));
    child.on("close", (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`${tool} failed (${code}): ${err.trim().slice(0, 2000)}`))));
    if (input) child.stdin.end(input);
    else child.stdin.end();
  });
}

// libpq's own variables, so the password never appears in a process list.
function pgEnv(databaseUrl) {
  const u = new URL(databaseUrl);
  return {
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: u.pathname.slice(1) || "postgres",
    PGSSLMODE: u.searchParams.get("sslmode") ?? (["localhost", "127.0.0.1"].includes(u.hostname) ? "disable" : "require"),
  };
}

// Row count of every table in the app's schemas.
export async function tableCounts(databaseUrl) {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  try {
    const tables = await sql`
      select table_schema as schema, table_name as name from information_schema.tables
      where table_schema in ('public', 'drizzle') and table_type = 'BASE TABLE' order by 1, 2`;
    const counts = {};
    for (const t of tables) {
      const [row] = await sql.unsafe(`select count(*)::int as n from "${t.schema}"."${t.name}"`);
      counts[`${t.schema}.${t.name}`] = row.n;
    }
    return counts;
  } finally {
    await sql.end();
  }
}

export const DUMP_ARGS = ["--format=custom", "--schema=public", "--schema=drizzle", "--no-owner"];
