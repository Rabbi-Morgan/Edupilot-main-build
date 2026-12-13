// Creates (or re-enables) an Administrator for a school and prints a one-time invitation link
// (30 days) to choose a password, so the first person can sign in and invite everyone else from
// Access → Users. The link is printed, not emailed, so this works before email is set up.
// For someone who already has a password it prints nothing to open: they use Forgot password.
//
//   npm run admin:create -- you@example.com "Your Name"            (school: wakefield)
//   npm run admin:create -- you@example.com "Your Name" other-slug
//
// Runs as the database owner (no row-level security): it is an operator tool, not app code.
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import postgres from "postgres";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const [rawEmail, fullName, schoolSlug = "wakefield"] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName?.trim()) {
  console.error('Usage: npm run admin:create -- you@example.com "Your Name" [school-slug]');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    const [school] = await tx`select id, name from schools where slug = ${schoolSlug}`;
    if (!school) throw new Error(`No school with slug "${schoolSlug}". Run npm run db:migrate first.`);

    // Username: the part of the email before "@", with a number added if the school has it.
    const base = (email.split("@")[0].replace(/[^a-z0-9._-]/g, "").slice(0, 26) || "admin").padEnd(3, "x");
    const taken = new Set((await tx`select username from users where school_id = ${school.id} and username like ${base + "%"}`).map((r) => r.username));
    let username = base;
    for (let n = 2; taken.has(username); n++) username = `${base}${n}`;

    const [user] = await tx`
      insert into users (school_id, email, username, full_name, status)
      values (${school.id}, ${email}, ${username}, ${fullName.trim()}, 'invited')
      on conflict (school_id, email)
        do update set status = case when users.status = 'disabled' then 'invited' else users.status end
      returning id, status, username`;

    const [group] = await tx`
      select id from groups where school_id = ${school.id} and key = 'administrator'`;
    await tx`
      insert into user_groups (school_id, user_id, group_id)
      values (${school.id}, ${user.id}, ${group.id})
      on conflict do nothing`;

    await tx`
      insert into audit_log (school_id, actor_name, action, summary, record_type, record_id, record_label, source)
      values (${school.id}, 'Setup command', 'user.admin_created', 'Made Administrator from the command line',
              'user', ${user.id}, ${fullName.trim()}, 'Command line')`;

    console.log(`${fullName.trim()} <${email}> is an Administrator of ${school.name}. Username: ${user.username}`);
    if (user.status === "active") {
      console.log("This person already has a password: sign in at /sign-in (or use Forgot password).");
      return;
    }
    // A fresh invitation; older unused ones stop working. Only the hash is stored.
    const token = randomBytes(32).toString("base64url");
    await tx`update account_links set revoked_at = now()
      where user_id = ${user.id} and kind = 'invitation' and used_at is null and revoked_at is null`;
    await tx`insert into account_links (school_id, user_id, kind, token_hash, expires_at)
      values (${school.id}, ${user.id}, 'invitation', ${createHash("sha256").update(token).digest("hex")}, now() + interval '30 days')`;
    await tx`
      insert into audit_log (school_id, actor_name, action, summary, record_type, record_id, record_label, source)
      values (${school.id}, 'Setup command', 'auth.invitation_sent', 'Printed an invitation link on the command line',
              'user', ${user.id}, ${fullName.trim()}, 'Command line')`;
    console.log("Open this link (once, within 30 days) to choose a password. Do not share it:");
    console.log(`${siteOrigin(schoolSlug)}/invite?token=${token}`);
  });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}

// S26: with ROOT_DOMAIN set, each school has its own address (same rule as src/features/school-address/rules.ts).
function siteOrigin(sub) {
  const url = new URL((process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, ""));
  const root = process.env.ROOT_DOMAIN?.trim().toLowerCase();
  if (root) url.hostname = `${sub}.${root}`;
  return url.origin;
}
