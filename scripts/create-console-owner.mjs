// Makes someone a platform owner and prints a one-time link to choose their password, for the
// Platform Console at /console. There is no sign-up page: owners are added only here.
//
//   npm run console:owner -- you@example.com "Your Name"
//
// Run it again for a fresh link (forgotten password): the old password keeps working until the
// new one is chosen. Runs as the database owner: it is an operator tool, not app code. The link
// works once and expires after 24 hours (PASSWORD_LINK_HOURS in src/features/platform/accounts.ts).
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import postgres from "postgres";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const [rawEmail, fullName] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName?.trim()) {
  console.error('Usage: npm run console:owner -- you@example.com "Your Name"');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}

const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const token = randomBytes(32).toString("base64url");
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    const [owner] = await tx`
      insert into platform_owners (full_name, email) values (${fullName.trim()}, ${email})
      on conflict (email) do update set full_name = excluded.full_name
      returning id`;
    await tx`
      insert into platform_tokens (owner_id, token_hash, expires_at)
      values (${owner.id}, ${createHash("sha256").update(token).digest("hex")}, now() + interval '24 hours')`;
  });
  console.log(`${fullName.trim()} <${email}> is a platform owner.`);
  console.log(`Choose a password here (works once, 24 hours). Do not share it:\n${appUrl}/console/password?token=${token}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
