# API

Edupilot uses Next.js server components and server actions. List every server action and
route handler here as it is added, with the permission it needs.

Permissions are checked on the server twice over: pages call `requirePermission()` (sends
the person to `/no-access`), and every service function calls `assertCan()` (throws
`ForbiddenError`), so a hand-made request to a server action is refused too.

## Pages

| Path | Added in | Who can open it | Purpose |
|---|---|---|---|
| /health | S0 | anyone | App and database status |
| /dev/components | S0 | development only (404 in production) | Component preview |
| /dev/components/app-shell | S0 | development only (404 in production) | AppShell layout preview |
| / | S0, changed S1 | anyone | Not signed in → /sign-in; can view users → /access/users; otherwise → /account/sessions (until the S13 dashboards) |
| /sign-in | S1 | anyone (signed-in people are sent on) | Ask for a sign-in email. Figma A02.1 |
| /sign-in/check | S1 | anyone who just asked | Enter the 6-digit code. Figma A02.2 |
| /welcome | S1 | signed in | "Welcome back". Figma A02.3 |
| /no-access | S1 | anyone | Shown when a page needs a permission the person does not have |
| /access/users | S1 | `users.view` | Users list, search, group filter, invite. Figma A04.1 |
| /access/users/[id] | S1 | `users.view` (changes need `users.manage`) | One person's groups and account status |
| /access/groups | S1 | `users.view` | Every person in every group |
| /access/permissions | S1 | `users.view` (changes need `users.manage`) | Permissions matrix. Figma A04.2 |
| /access/audit | S1 | `audit.view` | Audit log viewer. Figma A04.3 |
| /account/sessions | S1 | signed in (own sessions only) | Your sessions. Figma A02.5 |
| /dev/mail | S1 | development only (404 in production) | Emails the app would have sent |
| /setup | S2 | `school.manage` | Redirects to /setup/profile |
| /setup/profile | S2 | `school.manage` | School profile, bank account, logo, colour theme. Figma A03.1 |
| /setup/terms | S2 | `school.manage` | Sessions and terms. Figma A03.2 |
| /setup/classes | S2 | `school.manage` | Classes with arms, subjects per level. Figma A03.3 |
| /setup/grading | S2 | `school.manage` | Default grade bands and rubric levels |
| /setup/notifications | S2 | `school.manage` | On/off per notification type |

## Server actions

| Action | File | Added in | Permission | Audit record | Purpose |
|---|---|---|---|---|---|
| requestSignInAction | src/features/auth/actions.ts | S1 | none | — | Send a sign-in email (same answer whether or not the email exists) |
| resendCodeAction | src/features/auth/actions.ts | S1 | none | — | Send the email again (max 3 per 10 minutes) |
| verifyCodeAction | src/features/auth/actions.ts | S1 | none | `auth.signed_in`; `auth.code_blocked` after 5 wrong codes | Sign in with the 6-digit code |
| signOutAction | src/features/auth/actions.ts | S1 | signed in | `auth.signed_out` | Sign out this device |
| revokeSessionAction | src/features/auth/actions.ts | S1 | signed in, own session only | `auth.signed_out` | Sign out one of your other devices |
| revokeOtherSessionsAction | src/features/auth/actions.ts | S1 | signed in | `auth.signed_out` | Sign out everywhere else |
| inviteUserAction | src/features/users/actions.ts | S1 | `users.manage` | `user.invited` | Add a person and email them a sign-in link |
| saveUserGroupsAction | src/features/users/actions.ts | S1 | `users.manage` | `user.groups_changed` (old and new groups) | Set which groups a person is in |
| setUserDisabledAction | src/features/users/actions.ts | S1 | `users.manage` | `user.disabled` / `user.enabled` | Turn an account off (signs them out everywhere) or on |
| enableUserAction | src/features/users/actions.ts | S1 | `users.manage` | `user.enabled` | "Enable" button on the Users table |
| resendInviteAction | src/features/users/actions.ts | S1 | `users.manage` | `user.invite_resent` | "Resend" button on the Users table |
| togglePermissionAction | src/features/permissions/actions.ts | S1 | `users.manage` | `permission.changed` (old and new) | Tick or untick one cell of the matrix |
| resetPermissionsAction | src/features/permissions/actions.ts | S1 | `users.manage` | `permission.reset` | Put the matrix back to the standard defaults |
| saveProfileAction | src/features/setup/actions.ts | S2 | `school.manage` | `school.profile_updated` (changed fields only) | Save the School profile form |
| uploadLogoAction | src/features/setup/actions.ts | S2 | `school.manage` | `school.logo_changed` | Upload a logo (PNG/SVG/JPG, ≤ 2 MB) |
| removeLogoAction | src/features/setup/actions.ts | S2 | `school.manage` | `school.logo_removed` | Remove the logo |
| createSessionAction | src/features/setup/actions.ts | S2 | `school.manage` | `session.created` | New session with three terms |
| updateTermDatesAction | src/features/setup/actions.ts | S2 | `school.manage` | `term.dates_changed` | Change an upcoming or open term's dates |
| openTermAction / closeTermAction | src/features/setup/actions.ts | S2 | `school.manage` | `term.opened` / `term.closed` | Open the next term / close the open one |
| saveClassAction | src/features/setup/actions.ts | S2 | `school.manage` | `class.created` / `class.updated` | Add or edit a class and its arms |
| addSubjectAction / removeSubjectAction | src/features/setup/actions.ts | S2 | `school.manage` | `subject.added` / `subject.removed` | Subjects per level |
| saveGradeBandsAction | src/features/setup/actions.ts | S2 | `school.manage` | `grading.bands_saved` | Replace the grade bands |
| saveRubricAction | src/features/setup/actions.ts | S2 | `school.manage` | `grading.rubric_saved` | Replace the rubric levels |
| setNotificationAction | src/features/setup/actions.ts | S2 | `school.manage` | `notification.switched` | Turn one notification type on or off |

## Route handlers (HTTP endpoints)

| Method | Path | Added in | Permission | Purpose |
|---|---|---|---|---|
| GET | /auth/link?token=… | S1 | none (the token is the proof) | Sign in from the emailed link, then go to /welcome; a used or expired link goes to /sign-in?expired=1 |
| GET | /school/logo | S2 | signed in (own school only) | The school's logo; strict CSP and nosniff so an SVG cannot run scripts; 401 / 404 otherwise |

## Command line

| Command | Added in | Purpose |
|---|---|---|
| `npm run admin:create -- you@example.com "Your Name" [school-slug]` | S1 | Make (or re-enable) an Administrator so the first person can sign in. Audited as `user.admin_created` |
