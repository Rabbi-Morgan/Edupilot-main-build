# S2 School profile and academic structure — summary

Goal from the plan: "a school can describe itself."

## What you have now

- **School setup** in the left menu (and "Setup" in the phone bottom bar) for anyone with the
  new permission **"Manage school setup"**: Administrator and Director by default, changeable
  in the Permissions matrix like every other row.
- **School profile** (`/setup/profile`, Figma A03.1 / A03.m1): name, short name, motto,
  school type, address, phone, email, website; a **Bank account** card (bank name, account
  name, account number) that parents will see from S9; **logo** upload (PNG, SVG or JPG, up to
  2 MB, saved as soon as you choose it); **colour theme** (Indigo, Teal, Rose).
- **Branding applied to the UI.** The school's theme colours every signed-in page (buttons,
  active menu, chips, focus rings) as soon as you save. The top bar shows the open term,
  e.g. "2026/27 · First term".
- **Terms and sessions** (`/setup/terms`, A03.2 / A03.m2): "New session" with the dates of its
  three terms; each term is Upcoming → Open → Closed. Only one term is open in the school at a
  time, terms open in date order, dates never overlap, and closing asks first (from S7 it
  locks score entry). Finished sessions are listed under "Previous sessions".
- **Classes and subjects** (`/setup/classes`, A03.3 / A03.m3): "Add class" with a level and
  arms typed as "A, B" (Primary 5 → 5A, 5B); Edit adds or removes arms. Subjects are added per
  level and shown as chips grouped by level.
- **Grading** (`/setup/grading`): the school's default grade bands (A 70–100 … F 0–39) and
  early-years rubric levels (Emerging, Developing, Secure, Exceeding). Bands must cover 0 to
  100 with no gaps or overlaps; the server refuses anything else.
- **Notifications** (`/setup/notifications`): an on/off tick per message type (absence,
  calendar reminders, important notices, invoices, payment confirmations, results). Stored now;
  the sender obeys them from S10. Sign-in emails cannot be switched off.
- **Every change is audited** (who, when, old and new value) and the "Last changed by …" line
  under each setup page reads from the audit log.
- **Every new school** gets a profile, the default grade bands and rubric levels
  automatically, like its groups. Wakefield got them when migration 0005 ran.

## What changed from the plan

- **Teacher assignments** (Figma A03.4 / A03.m4) is in the School setup design but needs staff
  and pupils, so it moves to S3 (BACKLOG). Pupil counts and the Class teacher column wait too.
- Figma has no screens for the bank account, grading inside setup, notification switches, or
  the New session / Edit dates / Add class forms. They reuse the Figma card, Text Field,
  Select, Checkbox and Modal (DESIGN-GAPS #25–33).
- Figma's sidebar lists "General settings" and "Integrations"; nothing defines what they hold,
  so they are not built (DESIGN-GAPS #30).
- The logo is shown on the School profile page only: Figma has no place for it in the app
  shell (DESIGN-GAPS #33). Report cards, receipts and emails use it from S7/S9/S10.

## Your answers that shaped this sprint

| Question | Your choice |
|---|---|
| Grading | One school-wide default set now; S7 per-level schemes start as copies |
| Logo storage | In the database |
| Who edits setup | Administrator + Director (new matrix row) |
| Bank account | One account on the School profile |

## Not done / open

- Deleting a class or a session (BACKLOG) — later, once pupils and scores can depend on them.
- The theme does not apply to the sign-in pages (the school is unknown before sign-in).
- Dev pages still take 2–4 s because of the remote database (unchanged from S1).
- During S2 the connection to the Supabase pooler dropped repeatedly (ECONNRESET, DNS
  failures), so several full test runs failed on the network rather than the code. Every test
  file passed against the final code in at least one run; if a run fails with
  `CONNECTION_CLOSED` or `ENOTFOUND`, run it again. A failed run can leave an
  `edupilot_test_*` database behind; it is safe to drop.
