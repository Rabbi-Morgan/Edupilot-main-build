# S11 — data and API

## Tables (migrations 0024, 0025)

| Table | Columns | Notes |
|---|---|---|
| result_links | id, school_id, pupil_id, term_id, token_hash (unique), token_encrypted, expires_on, failed_attempts, locked_at, revoked_at, open_count, last_opened_at, created_by, created_at | one working link per pupil and term; the token is looked up by its SHA-256 hash and kept encrypted (AES-256-GCM, SECRETS_KEY) so staff can copy it again |
| result_link_events | id, school_id, link_id, event (created / shared / opened / wrong_digits / locked / unlocked / revoked / fee_blocked), by_user_id, by_name, detail, created_at | the history on the link page |

Both have RLS (`<table>_current_school`) and grants to `edupilot_app` (SELECT, INSERT, UPDATE on
links; SELECT, INSERT on events).

## Permissions

| Key | Default groups | Meaning |
|---|---|---|
| portal.view | Parent | Use the parent portal |
| result_links.manage | Administrator, Administration | Create, copy, send, unlock, re-issue links |
| result_links.view | Director, Administrator, Administration | See links and history; revoke |

New notification type: `contact_changed` (to the school office and the old email).

## Pages

| Route | Permission | Purpose |
|---|---|---|
| /parent, /parent/results, /attendance, /fees, /notices, /more (`?child=`) | `portal.view` | Parent portal. Figma A09 |
| /parent/photo?child= | `portal.view`, own child | Child's photo |
| /print/child-card?child=&term= | `portal.view`, own child, not fee blocked | A4 report card |
| /print/receipts/[id] | `payments.*` or the parent of the invoice's pupil | Receipt |
| /results/links, /new, /[id] | `result_links.view` (create: `.manage`) | Staff link pages. Figma A07.15–17 |
| /r/[token], /r/[token]/photo | public; the four digits give a 30-minute pass cookie on path /r | The parent's result link |
| /auth/link?token= | public | Sign in button page (replaces the S1 GET route) |

## Server actions

| Action | Permission | Audit |
|---|---|---|
| signInWithLinkAction | the token | sign-in |
| claimPaymentAction | `portal.view`, own child | `payment.recorded` |
| updateMyContactAction | `portal.view` | `guardian.contact_changed` |
| createResultLinksAction | `result_links.manage` | `result_links.created` |
| revokeResultLinkAction | `result_links.view` | `result_link.revoked` |
| unlockResultLinkAction, reissueResultLinkAction, shareResultLinkAction | `result_links.manage` | link events (+ audit for unlock / re-issue) |
| checkLinkDigitsAction | public | link events |

Parent accounts: `parent.account_created`, `parent.group_added` (written by the sign-in request).
