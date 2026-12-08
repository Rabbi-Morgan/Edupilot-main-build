# S1 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Sign-in screen text and layout | `src/features/auth/ui/SignInForm.tsx`, `CodeForm.tsx`, `AuthLayout.tsx` | Pages are in `src/app/sign-in/`, `src/app/welcome/` |
| The blue brand panel on the sign-in screens | `src/features/auth/ui/AuthLayout.tsx` + `.module.css` | |
| How long links and codes last, wrong-code limit, emails per 10 minutes | `src/features/auth/sign-in.ts` → `LINK_MINUTES`, `MAX_CODE_ATTEMPTS`, `MAX_EMAILS_PER_WINDOW` | |
| How long sessions last | `src/features/auth/sessions.ts` → `SESSION_DAYS` | The Sessions page text uses the same number |
| The sign-in email wording | `src/features/email/sign-in-email.ts` | |
| Send real email | `.env.local` → `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL` | Sending code is `src/features/email/send.ts` |
| Add a permission (a new row in the matrix) | `src/features/permissions/catalogue.ts` → `PERMISSIONS` | Then use it with `assertCan(actor, "your.key")`. To give it to groups by default, add a migration that updates `edupilot_seed_school` |
| Lock a permission row | `catalogue.ts` → `locked: true` and `LOCKED_PERMISSION_GROUPS` | |
| Default permissions for new schools / "Reset to default" | the `edupilot_seed_school` function in a **new** migration (copy it from `drizzle/0003_s1_rls.sql`) | Never edit a migration that has already run |
| Group names | the same function; existing schools: rename in the `groups` table | The `key` must not change; code uses it |
| The left menu for signed-in pages | `src/app/(app)/layout.tsx` → `sidebarFor`, `bottomNavFor` | Hiding a link does not protect the page; the page's own check does |
| Who may open a page | top of the page file: `requirePermission("…")` | |
| Who may do an action | the service function: `assertCan(actor, "…")` in `src/features/<feature>/service.ts` | |
| Users table columns, chips, row buttons | `src/app/(app)/access/users/page.tsx` | |
| Invite modal | `src/features/users/ui/InviteUser.tsx` | |
| Manage user page | `src/app/(app)/access/users/[id]/page.tsx`, `src/features/users/ui/ManageUser.tsx` | |
| Last-Administrator protection, invite rules | `src/features/users/service.ts` | |
| Permissions matrix look | `src/app/(app)/access/permissions/page.tsx`, `src/features/permissions/ui/matrix.module.css` | |
| Audit log filters and columns | `src/app/(app)/access/audit/page.tsx`, `src/features/audit/list.ts` | |
| What gets written to the audit log | the `recordAudit(...)` call next to each change in the service files | |
| Shared look of the access pages | `src/features/users/ui/access.module.css` | |
| Date format ("Today, 14:02") | `src/lib/format.ts` | |
| Tabs, Checkbox, FilterChips | `src/components/<Name>/` | Preview at `/dev/components` |
| Make an Administrator | `npm run admin:create -- email "Name" [school-slug]` | Script: `scripts/create-admin.mjs` |
