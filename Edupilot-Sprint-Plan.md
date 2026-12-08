# Edupilot Build Plan: 18 Sprints

Stack: Next.js + TypeScript + PostgreSQL (hosted, e.g. Supabase or Neon). One multi-tenant database for all schools. Built with Claude Code on your computer, one sprint per session.

## 1. How every sprint runs

Each sprint is one Claude Code session. Do not start sprint N+1 until sprint N passes its acceptance checklist.

**Start of session.** Paste the sprint's block from section 4 plus this instruction: "Read CLAUDE.md and docs/ARCHITECTURE.md first. Build only the deliverables listed. Do not touch out-of-scope items. Write the four docs at the end."

**Definition of done (all must be true):**
1. Every deliverable listed works.
2. Automated tests pass, including a tenant-isolation test (school A cannot read school B).
3. Acceptance checklist verified by you by hand.
4. Four docs written to `docs/sprints/Sxx/`.
5. Code committed to git with a tag `sprint-xx-done`.

**Four docs after every sprint** (`docs/sprints/Sxx/`):
| File | Content |
|---|---|
| `summary.md` | Plain-language: what was built, how it works, what changed |
| `where-to-edit.md` | Which files to change for common edits (wording, fields, colours, layouts) |
| `acceptance.md` | Step-by-step manual test you run before the next sprint |
| `data-and-api.md` | Tables, fields and endpoints added or changed (also merged into `docs/DATA-MODEL.md` and `docs/API.md`) |

## 2. Rules fixed for the whole build (go in CLAUDE.md in Sprint 0)

- Every table carries `school_id`. Every query filters by it. Enforced in one data-access layer plus Postgres row-level security.
- Permissions are checked on the server, never only in the UI.
- Each school's name, logo, colours and report layouts come from settings, never hard-coded. Wakefield is the first row, not special code.
- Every approval, payment confirmation, score edit and attendance correction writes an audit record (who, when, old value, new value).
- Every notification type has an on/off switch per school.
- Plain, small modules. One feature per folder. Comments explain why, not what. No clever abstractions: you must be able to edit it.
- The Figma file "Edupilot | Product Design System" (key Kdf1Qr842Z4olLfFuE6pT0, v2 board) is the source of truth for every screen and component, read through the Figma MCP tools. Missing screens are logged in docs/DESIGN-GAPS.md, never invented. Design tokens come from the Figma v2 board: Plus Jakarta Sans headings, Inter UI, JetBrains Mono references, school theme colour as a variable.
- No new library without a one-line justification in `docs/DECISIONS.md`.

## 3. Quality targets (tested in Sprint 17, respected from Sprint 0)

Gate scan speed, page speed, result-day load, calculation correctness, availability, data safety and security. Design for roughly 2,100 pupils (6x Wakefield's 350) and 340 staff in one deployment.

## 4. Sprints

### S0. Foundation
**Goal:** an empty but correct app everything else sits on.
**Deliverables:** Next.js + TypeScript project; Postgres connection and migrations; multi-tenant data layer with row-level security; environment config; design tokens and base components (button, input, table, modal, toast, layout shell); CLAUDE.md; docs scaffolding; CI running tests and lint; one health-check page.
**Out of scope:** any login, any school feature.
**Acceptance:** app runs locally and on a staging URL; tenant-isolation test passes; a new migration applies cleanly on an empty database.

### S1. Sign-in, groups and permissions
**Goal:** people can log in and see only what their group allows.
**Deliverables:** emailed sign-in link (no passwords); user accounts; permission groups with a seed list (Administrator, Director/Head of School, Management, Administration, Accountant, Registrar, Class Teacher, Subject Teacher, Gate Staff, Parent, Pupil); a person can belong to several groups; Administrator assigns groups; Director can see every person in every group; audit log table and viewer.
**Out of scope:** school profile, pupils.
**Acceptance:** a user in two groups sees the union of both; a Parent cannot open an admin URL; Director sees all users.
**Depends on:** S0.

### S2. School profile and academic structure
**Goal:** a school can describe itself.
**Deliverables:** school profile (name, logo, colours, bank account shown to parents); sessions and 3 terms; classes with arms (5A, 5B); subjects; grading rules; early-years rubric scale; per-school notification switches page (switches stored now, used in S10); per-school branding applied to the UI.
**Acceptance:** create Wakefield profile; switch theme colour and see the UI change; create Primary 5 with arms A and B.
**Depends on:** S1.

### S3. People records
**Goal:** every pupil, guardian and staff member exists in the system.
**Deliverables:** pupil records (Claude proposes admission fields and school ID format; you confirm); guardians linked into families; a unique family QR code per family; staff records; teacher-to-class and teacher-to-subject assignment; subject-to-pupil assignment; pupil photo; CSV import with a downloadable template and an error report.
**Out of scope:** payroll, admissions workflow.
**Acceptance:** import 350 pupils from a CSV; a bad row is reported, not silently dropped; one family with three children shares one QR.
**Depends on:** S2.

### S4. Admissions
**Goal:** new pupils enter by registrar or online application.
**Deliverables:** registrar direct entry; optional public online application form (school can switch it off); application statuses (received, test scheduled, admitted, declined); admit converts an application into a pupil record plus family; application page branded per school.
**Out of scope:** online entrance test, payment of application fee.
**Acceptance:** online application to admitted pupil appears in S3 records with no retyping.
**Depends on:** S3.

### S5. Calendar
**Goal:** one school calendar, easy to load.
**Deliverables:** manual event creation; import by CSV and ICS (recommended: both are plain text and need no third-party service; a PDF calendar is retyped once into the CSV template); event types (open day, holiday, exam, event); approval by management or Head of School before parents see an event; staff and parent calendar views; calendar marks open days used by attendance; "calendar not used" mode where open days are marked by hand.
**Out of scope:** reminder sending (S10).
**Acceptance:** import a 2026/27 term calendar file; an unapproved event is invisible to a parent.
**Depends on:** S2.

### S6. Attendance and gate QR
**Goal:** gate scanning and daily attendance.
**Deliverables:** phone-based gate scanner page (camera QR scan); scan-in preselects all children of the family, staff can deselect; scan-in marks morning and afternoon present; scan-out before end of day removes afternoon; class teacher confirmation screen; unconfirmed records auto-confirm at end of day; manual marking and correction by Administration, Management and Administrator with audit; half-day counting (0.5); admin absentee list; no link to the old Google Sheets system.
**Out of scope:** absence messages (S10).
**Acceptance:** scan a family of three, deselect one, see two present and one absent; early scan-out leaves morning only and counts 0.5; scan completes under the speed target on a mid-range phone.
**Depends on:** S3, S5.

### S7. Results entry and approval
**Goal:** teachers enter scores, authorised people approve.
**Deliverables:** assessment structure per school (CA components, exam, weights, set in S2 settings); score and comment entry grid per class and subject; early-years rubric entry with a comment for every subject; Head of School comment field; single-stage approval by any authorised person with approver name and time shown; reopen for editing; Administrator can edit scores and comments; class average calculated, no ranking.
**Out of scope:** report card layout (S8), promotion (S13).
**Acceptance:** enter, submit, approve, reopen, edit and re-approve; audit shows each step; totals match a hand calculation on 5 sample pupils.
**Depends on:** S3.

### S8. Report cards
**Goal:** printable report cards in the chosen layouts.
**Deliverables:** layouts: Wakefield individual, Wakefield group, popular (coloured), normal, early-years narrative; layout chosen per class level in settings; attendance on the card counts halves; school branding; PDF export per pupil and per class; preview before approval; no positions shown.
**Acceptance:** the five layouts render for sample pupils; a card matches the Excel original's numbers for 3 Wakefield pupils.
**Depends on:** S6, S7.

### S9. Fees and payments
**Goal:** invoices, bank-transfer confirmation, receipts and fee blocks.
**Deliverables:** school-defined fee items; invoice generation per term; school bank account shown to parent; parent enters the bank reference; confirmation by Administration, Management or IT in charge (not the tech Administrator); e-invoice then receipt; installment plans; fee block on the "school fees" item only, starting 6 weeks after term resumption, hiding report cards and results; override by Administration, Management and IT admin; Accountant and Director dashboards with term and session totals; fee-item editing restricted to Administration, Director and Accountant.
**Out of scope:** payment gateways, bus fee (S12 attaches to this).
**Acceptance:** unpaid pupil is blocked on day 43 and unblocked by confirmation; installment pupil is never blocked; totals appear only for Accountant and Director.
**Depends on:** S3, S8.

### S10. Notifications
**Goal:** messages go out reliably and cost-controlled.
**Deliverables:** message queue with retry and delivery log; channels: email (always), SMS and WhatsApp through the school's own provider account (adapter, off until configured); absence message by 11 AM in a caring tone, none for normal attendance; calendar reminders one week before and on the Sunday of the event week for approved non-routine events; important notice messages; every type switchable per school; admin delivery log with failures.
**Acceptance:** absent pupil triggers one message before 11 AM; a switched-off type sends nothing; a failed send retries and is logged.
**Depends on:** S5, S6.

### S11. Parent portal
**Goal:** everything a parent needs on day one.
**Deliverables:** emailed sign-in link; result access by generated link (staff can copy it to send over WhatsApp); report cards, attendance, invoices and receipts, bank reference entry, calendar, announcements, pupil profile and photo, child's teacher, update own phone and email; bus route and zone slot (filled in S12); fee-block behaviour from S9; mobile-first.
**Acceptance:** a parent with two children switches between them; a blocked parent cannot open the result link; link expires and can be re-issued.
**Depends on:** S8, S9, S10.

### S12. Transport
**Goal:** routes, zones and pupils on buses.
**Deliverables:** routes and stops; stops grouped into zones; fee per zone; pupil-to-bus assignment; driver and vehicle records; bus fee added to the invoice; parent sees route, zone and stop; admin route overview.
**Out of scope:** scan-on/off, late-bus messages, live tracking, automatic route optimisation.
**Open item:** mid-term join/leave fee rule is unconfirmed with Wakefield; build a school-set rule field and default to full-term charge until confirmed.
**Acceptance:** assigning a pupil to Zone B adds the Zone B fee to the next invoice.
**Depends on:** S9, S11.

### S13. Role dashboards
**Goal:** a useful first screen per role.
**Deliverables:** Director dashboard (attendance, results progress, absentees, fee totals); Administration dashboard; Teacher dashboard (my classes, pending entries, confirmations); Accountant dashboard; each uses real data from earlier sprints; built to the Figma v2 Director-home design.
**Acceptance:** each role sees only its own widgets; numbers match the underlying records.
**Depends on:** S6 to S12.

### S14. Promotion and session rollover
**Goal:** move pupils up at session end.
**Deliverables:** school-set thresholds (pass mark, required subjects); automatic promotion proposal from the average of completed terms; management edits the proposal; arm reshuffling by management; new session creation; apply promotion; reversible until locked.
**Acceptance:** proposal from 3 complete terms and from 2 incomplete terms both compute correctly; applying moves pupils and keeps history.
**Depends on:** S7.

### S15. Exam practice: question bank and standalone app
**Goal:** the separate practice app exists with content.
**Deliverables:** standalone app with its own endpoint and sign-up; central question bank only; question types: multiple choice, multiple answer, true/false, fill-in, maths and diagrams, passages; Excel/CSV import template and validator; exam categories (Nigerian national, international, school-level); free practice mode with instant feedback; outside pupil free sign-up; signed one-click link from the school app for enrolled pupils.
**Out of scope:** AI-generated questions, essay questions, school-contributed banks.
**Acceptance:** import 200 questions with 5 invalid rows reported; an enrolled pupil lands in practice without a second login.
**Depends on:** S1, S3.

### S16. Exam practice: mocks and result sync
**Goal:** timed mock exams with results visible to the school.
**Deliverables:** real-format mock builder; timer with auto-submit; anti-cheating controls (tab-leave detection, randomised order, one attempt per code); mock codes you issue and outsiders redeem; score and review with weak topics; results sent back to the school app for parent, class/subject teachers and management (view only); outside pupil dashboard.
**Acceptance:** timer expiry auto-submits; reused code is rejected; a mock result appears in the parent portal and teacher view.
**Depends on:** S11, S15.

### S17. Hardening, data load and pilot
**Goal:** safe to run at Wakefield.
**Deliverables:** optional import of about 4 sessions of Wakefield Excel history; load test at result-day volume and 6x size; security review (permissions, tenant isolation, link tokens, rate limits); automated daily backups with a tested restore; uptime monitoring and error alerts; staff training guide and short video script; go-live and rollback checklist.
**Acceptance:** all seven quality targets measured and recorded; backup restored into a clean database; pilot checklist signed.
**Depends on:** all.

## 5. Release grouping

| Release | Sprints | Meaning |
|---|---|---|
| Core | S0 to S11 | Wakefield can run a term on it |
| R1 complete | S12 to S17 | Transport, dashboards, promotion, exam practice, pilot-ready |
| Later | Staff payroll, timetable (manual upload), hostel, private school question banks | Not in this plan |

## 6. Decisions to make before S0

1. Hosting and database provider (recommended: Vercel + Supabase or Neon; keeps your central database managed).
2. ORM (recommended: Drizzle or Prisma; Claude picks one and records it in DECISIONS.md).
3. Email sender (Resend or similar) and SMS/WhatsApp provider shortlist (needed by S10).
4. PDF method for report cards (recommended: server-side HTML to PDF).
5. Wakefield's mid-term bus fee rule (needed by S12).
