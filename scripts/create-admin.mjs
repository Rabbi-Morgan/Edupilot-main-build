// Creates (or re-enables) an Administrator for a school, so someone can sign in the first
// time and invite everyone else from the Users page.
//
//   npm run admin:create -- you@example.com "Your Name"            (school: wakefield)
//   npm run admin:create -- you@example.com "Your Name" other-slug
//
// Runs as the database owner (no row-level security): it is an operator tool, not app code.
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

    const [user] = await tx`
      insert into users (school_id, email, full_name, status)
      values (${school.id}, ${email}, ${fullName.trim()}, 'invited')
      on conflict (school_id, email)
        do update set status = case when users.status = 'disabled' then 'invited' else users.status end
      returning id, status`;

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

    console.log(`${fullName.trim()} <${email}> is an Administrator of ${school.name}.`);
    console.log("Sign in at /sign-in with that email.");
  });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
