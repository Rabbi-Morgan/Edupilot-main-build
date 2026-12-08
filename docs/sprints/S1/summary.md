# S1 Sign-in, groups and permissions — summary

## What you have now

- **Sign-in without passwords.** A person types their school email and gets one email with a
  sign-in link and a 6-digit code (either works, once, for 10 minutes). Figma A02.1–A02.3.
- **A dev inbox.** Until you set `RESEND_API_KEY`, emails are not sent: they appear at
  http://localhost:3000/dev/mail and in the terminal. Production refuses to start without it.
- **User accounts.** Invited → Active (after first sign-in) → Disabled (cannot sign in; signed
  out everywhere). Each account belongs to one school.
- **11 permission groups per school**, created automatically for every new school:
  Administrator, Director / Head of School, Management, Administration, Accountant, Registrar,
  Class Teacher, Subject Teacher, Gate Staff, Parent, Pupil.
- **A person can be in several groups** and can do everything any of them allows.
- **Users page** (`/access/users`, Figma A04.1): search, filter by group, invite, resend, enable,
  and a Manage page per person to set their groups or turn their account off.
- **Groups page** (`/access/groups`): every person in every group.
- **Permissions matrix** (`/access/permissions`, Figma A04.2): the Administrator ticks and
  unticks; fee and payment rows are fixed to Director and Accountant; "Reset to default".
  On phones, one group at a time.
- **Audit log** (`/access/audit`, Figma A04.3): sign-ins, blocked sign-ins, invites, group
  changes, account on/off, permission changes, sign-outs — who, when, old and new value. The
  app can add to it but never change or delete it.
- **Your sessions** (`/account/sessions`, Figma A02.5): every person sees their own signed-in
  devices and can sign them out.
- **Checks on the server.** Every page and every action checks the permission on the server.
  A Parent who types an admin address sees "You do not have access to that page".
- **`npm run admin:create`** makes a school's first Administrator from the command line.
- **New base components:** Tabs, Checkbox, FilterChips (at `/dev/components`). AppShell now
  shows the school name in the top bar, marks the current page itself, and has a sign-out
  button in the sidebar.

## What changed from the plan

- The plan says "emailed sign-in link"; Figma shows a code. You chose both, in one email.
- Figma's matrix shows 5 groups; all 11 are shown. Defaults for Management, Registrar,
  Subject Teacher and Gate Staff are **my proposal** — please check them on the Permissions
  page (list in `data-and-api.md`).
- Added one permission Figma does not have, **"View users and groups"**, so the Director can
  see everyone without being able to change groups.
- Screens Figma does not have were built from existing patterns and logged in
  `docs/DESIGN-GAPS.md` (#13–#24): Groups page, Manage user page, Invite modal, no-access page,
  sign-out button.
- `cacheComponents` is now off (every signed-in page is personal).

## Not built (by design)

School profile, pupils, the S13 dashboards (signing in lands on the Users page or Your
sessions for now), Support access, audit export, the sessions "Place" column, the term chip in
the top bar (S2), real email sending (needs your Resend key). Phone layouts for the Audit log
and Sessions still show the desktop table scrolling sideways (BACKLOG).
