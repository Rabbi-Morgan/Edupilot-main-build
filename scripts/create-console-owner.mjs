// Makes someone a platform owner and prints a one-time link to choose their password, for the
// Platform Console at /console. There is no sign-up page: owners are added only here.
//
//   npm run console:owner -- you@example.com "Your Name"
//   npm run console:owner -- helper@example.com "Their Name" --support      view and acknowledge only
//   npm run console:owner -- you@example.com "Your Name" --reset-two-step   lost phone and recovery codes
//
// Run it again for a fresh link (forgotten password): the old password keeps working until the
// new one is chosen. Runs as the database owner: it is an operator tool, not app code. The link
// works once and expires after 24 hours (PASSWORD_LINK_HOURS in src/features/platform/accounts.ts).
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import postgres from "postgres";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const args = process.argv.slice(2);
const [rawEmail, fullName] = args.filter((a) => !a.startsWith("--"));
// The role changes only when a flag says so, so a fresh link never promotes Support to owner.
const role = args.includes("--support") ? "support" : args.includes("--owner") ? "owner" : null;
const resetTwoStep = args.includes("--reset-two-step");
const email = rawEmail?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName?.trim()) {
  console.error('Usage: npm run console:owner -- you@example.com "Your Name"');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}

const token = randomBytes(32).toString("base64url");
let roleNow = "owner";
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    const [owner] = await tx`
      insert into platform_owners (full_name, email, role) values (${fullName.trim()}, ${email}, ${role ?? "owner"})
      on conflict (email) do update set full_name = excluded.full_name, role = coalesce(${role}, platform_owners.role)
      returning id, role`;
    if (resetTwoStep) {
      // The authenticator is set up again at the next sign-in (a new QR code).
      await tx`
        update platform_owners set totp_secret = null, totp_enabled_at = null, totp_last_step = null, recovery_code_hashes = '{}'
        where id = ${owner.id}`;
      await tx`delete from platform_sessions where owner_id = ${owner.id}`;
      await tx`
        insert into platform_audit (owner_id, owner_name, action, summary)
        values (${owner.id}, ${fullName.trim()}, 'owner.two_step_reset', 'Two-step sign-in reset with npm run console:owner')`;
    }
    roleNow = owner.role;
    await tx`
      insert into platform_tokens (owner_id, token_hash, expires_at)
      values (${owner.id}, ${createHash("sha256").update(token).digest("hex")}, now() + interval '24 hours')`;
  });
  console.log(`${fullName.trim()} <${email}> can use the Platform Console as ${roleNow === "support" ? "Support (view only)" : "an owner"}.`);
  if (resetTwoStep) console.log("Two-step sign-in is reset: they scan a new QR code at the next sign-in.");
  console.log(`Choose a password here (works once, 24 hours). Do not share it:\n${siteOrigin("console")}/console/password?token=${token}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}

// S26: with ROOT_DOMAIN set, the console has its own address (same rule as src/features/school-address/rules.ts).
function siteOrigin(sub) {
  const url = new URL((process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, ""));
  const root = process.env.ROOT_DOMAIN?.trim().toLowerCase();
  if (root) url.hostname = `${sub}.${root}`;
  return url.origin;
}
