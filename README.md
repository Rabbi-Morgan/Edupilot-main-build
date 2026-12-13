# Edupilot

Multi-school school management system. First school: Wakefield International School.

## Run it

1. Install Node 24 and npm.
2. `npm install`
3. Copy `.env.example` to `.env.local` and set `DATABASE_URL`.
4. `npm run dev`, then open http://localhost:3000/health

`npm run check` runs lint, type-check and tests.

Start with `CLAUDE.md` and `docs/ARCHITECTURE.md`. Sprint notes are in `docs/sprints/`.

## Signing in (staff and parents)

Accounts use passwords. There is no sign-up page and no emailed sign-in link.

1. **First Administrator of a school:** `npm run admin:create -- you@example.com "Your Name" [school-slug]`
   prints a one-time invitation link (30 days). Open it, choose a password, and you are signed in.
2. **Everyone else:** an Administrator adds them on Access → Users → Add user (name, email,
   optional username, groups; parents are in the Parent group). Ticking "Email the invitation
   now" sends the invitation. For go-live, Access → Users has "Make parent accounts for
   guardians" and "Invite everyone waiting".
3. **Invitation link:** `/invite?token=…`. Opening it uses nothing up (mail scanners open links);
   pressing **Set password and sign in** with an acceptable password uses it, once. Sending a new
   invitation cancels the old link.
4. **Sign in** at `/sign-in` with a username, email or (parents) a child's School ID, plus the
   password. Every failure shows the same message. 10 wrong passwords lock the account for 15
   minutes.
5. **Forgot password** at `/forgot-password`: a reset link (1 hour, once). The page answers the
   same whether or not the account exists.
6. **Change password** at Account → Password. Every other signed-in device is signed out.

Passwords: at least 10 characters, not a common password, nothing else. They are hashed with
argon2id (built into Node 24) in the `user_passwords` table, which the app's database role
cannot read; Administrators see only a status (Active, Locked, Invited, Invitation expired, Not
invited yet, Disabled). Code: `src/features/auth/`. Details: `docs/ARCHITECTURE.md`, `docs/API.md`.
