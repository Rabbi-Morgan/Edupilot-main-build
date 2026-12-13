# Security review (S17, 2026-12-10)

Scope from the plan: permissions, tenant isolation, link tokens, rate limits. Checked against
the brief's section 20.2. Result: **no open finding that blocks the pilot.** Items marked
*owner* need a decision or an action outside the code.

## 1. Permissions (server side)

| Check | How | Result |
|---|---|---|
| Every server action finds the person first | Script over all 20 `actions.ts` files: each exported action calls `requireActor()`, the Practice or parent guards, or is a public sign-in / link / application step | Pass |
| Every service that takes a signed-in person checks a permission | Script over `src/features`: 23 functions flagged; each one checks deeper (`assertArmReports`, `requireMyChild`, `canWriteHead`, `may…`) or is a read of setup data only reachable from pages that call `requirePermission()` | Pass. Defence in depth: add `assertCan` to the setup readers (BACKLOG) |
| Every route handler checks who is asking | All 16 `route.ts` files: sign-in, Practice sign-in, CRON_SECRET, or public by design (`/health/check`, `/apply/<slug>/logo`, `/practice/enter` with a one-time token) | Pass |
| Pages | `requirePermission()` at the top of every signed-in page; the menu hides what the person cannot open, but the server decides | Pass |
| Tests | A permission test per action in every sprint's test file (S1–S17) | Pass in CI |

## 2. Tenant isolation

- Every tenant table has `school_id`, a row-level security policy (copied from `school_notes`)
  and is read only through `withSchool()`, which switches to the restricted `edupilot_app`
  role. `tests/migrations.test.ts` checks RLS is on for all 65 tenant tables.
- Each sprint's test file includes a tenant-isolation test (a second school sees nothing and
  cannot write a row for the first). S17 adds it for `import_batches` and `history_results`.
- The cross-school reads are few and marked "CROSS-SCHOOL ACCESS" (CLAUDE.md lists them).
- Central data (Practice, operations tables) has RLS on with **no** grant to `edupilot_app`;
  tests check there is no grant.
- Parents: every portal query goes through `requireMyChild()`; another family's child gives
  "not found", not "forbidden" (S11 tests). Ids are random UUIDs.

## 3. Tokens

| Token | Stored as | Lifetime | Other protection |
|---|---|---|---|
| Password | argon2id (`user_passwords`, no grant for the app role) | until changed | 10+ characters, not common; 10 wrong → locked 15 minutes; one error message for every failure |
| Invitation link | SHA-256 hash | 30 days, one use; a new one cancels the old | Only the Set password button uses it (mail scanners) |
| Password reset link | SHA-256 hash | 1 hour, one use | Same answer for unknown accounts; resetting signs out every device |
| Session cookie | SHA-256 hash | 30 days, revocable on "Your devices" | httpOnly, SameSite=Lax, Secure in production |
| Result link | SHA-256 hash + encrypted copy (to resend) | Until its expiry date, revocable | Last 4 digits of a guardian phone, locked after 5 wrong; fee block |
| Family QR | Random token, never names | Reissue makes the old card stop working | Works only in its own school |
| Practice codes | SHA-256 hash | Batch date, one use | Rate limit per account (S17) |
| Practice parent link | Hash | 5 minutes, one use | Never emailed |

New in S17: `Referrer-Policy: no-referrer` (`next.config.ts`) so a token in the address is
never sent to another site.

## 4. Rate limits (S17)

`src/features/operations/rate-limit.ts`, counters hashed (no email or IP stored):

| What | Limit |
|---|---|
| Password sign-in | 20 per identifier and 100 per network per 15 minutes, plus the 15-minute account lock |
| Forgot password | 3 per identifier and 20 per network per hour (silent: the page looks the same) |
| Invitations | 5 per person per hour |
| Practice sign-in | 30 per network per 15 minutes, plus the account lock after wrong passwords |
| Practice sign-up / password reset | 10 per network per hour |
| Practice code redeem | 10 per account per hour |
| Result-link digits | 30 per network per hour, plus 5 per link |
| Public application form | 3 per phone per day, 60 per school per hour, hidden honeypot field (S4) |

## 5. Other checks

- **Headers (S17):** no framing (`X-Frame-Options: DENY`, `frame-ancestors 'none'`),
  `nosniff`, camera only for this site (gate), HSTS.
- **Secrets:** `.env.local` is git-ignored; provider keys are encrypted with `SECRETS_KEY`
  (AES-256-GCM), the key outside the database. Backups are encrypted with `BACKUP_PASSPHRASE`.
- **Audit log:** the app role has no UPDATE or DELETE on `audit_log` (`drizzle/0003`), so the
  app cannot change history. The brief asks for a trigger; a grant is the same wall for the app.
  The database owner can still change it — keep that password with the owner only.
- **Uploads:** size and first-bytes checks on photos and logos; SVG logos served with headers
  that stop scripts; CSV parsed as text, never executed.
- **Errors:** alerts carry the path (ids removed) and the message, never the request body.

## 6. For the owner (outside the code)

- *owner* Keep the GitHub repository **private** (backups are stored as its artifacts).
- *owner* No platform-owner account exists: the owner works through the database and
  scripts. The brief's platform account with a second factor is BACKLOG; until then, protect
  the Supabase, Vercel and GitHub accounts with two-factor sign-in.
- *owner* Nigeria Data Protection Act: data processing agreement with each school, NDPC
  registration and hosting region are still open (brief 20.3). Settle before real pupil data.
- *owner* CSV exports: cells starting with `= + - @` (BACKLOG, low risk: staff only).
