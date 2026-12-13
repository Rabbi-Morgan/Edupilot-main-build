// Makes someone a Practice team editor (S15) and prints a link to choose their password.
// Editors manage the central question bank at /practice/team.
//
//   npm run practice:editor -- you@example.com "Your Name"
//
// Runs as the database owner: it is an operator tool, not app code. The link works once and
// expires after 24 hours; run the command again for a fresh one.
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import postgres from "postgres";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const [rawEmail, fullName] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName?.trim()) {
  console.error('Usage: npm run practice:editor -- you@example.com "Your Name"');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}

const token = randomBytes(32).toString("base64url");
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    const [account] = await tx`
      insert into practice_accounts (full_name, email, role)
      values (${fullName.trim()}, ${email}, 'editor')
      on conflict (email) where email is not null do update set role = 'editor'
      returning id`;
    await tx`
      insert into practice_tokens (kind, account_id, token_hash, expires_at)
      values ('reset', ${account.id}, ${createHash("sha256").update(token).digest("hex")}, now() + interval '24 hours')`;
  });
  console.log(`${fullName.trim()} is a Practice editor.`);
  console.log(`Choose a password here (works once, 24 hours):\n${siteOrigin("practice")}/practice/reset?token=${token}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}

// S26: with ROOT_DOMAIN set, Practice has its own address (same rule as src/features/school-address/rules.ts).
function siteOrigin(sub) {
  const url = new URL((process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, ""));
  const root = process.env.ROOT_DOMAIN?.trim().toLowerCase();
  if (root) url.hostname = `${sub}.${root}`;
  return url.origin;
}
