# S3 People records — summary

Goal from the plan: "every pupil, guardian and staff member exists in the system."

## What you have now

- **Pupils and families** in the left menu (and "Pupils" in the phone bottom bar) for anyone
  with "View pupils": Pupils, Guardians, Families and QR.
- **Pupil list** (`/pupils`, Figma A05.1 / A05.m1): search by name, School ID or guardian
  phone; filter chips by level and "New this term"; 50 a page with Previous / Next.
- **Add pupil** (`/pupils/new`, A05.4): first and last name, date of birth, gender, class arm,
  admission date, home address, photo, and the first guardian (name, relationship, phone,
  email). The School ID is shown before saving and issued on save.
- **School ID** = `<short name>/<year admitted>/<4-digit number>`, e.g. **WIS/2026/0413**. The
  number carries on from the school's highest number; imported pupils keep their own IDs.
  Two people saving at the same moment never get the same number (a database lock).
- **Pupil profile** (`/pupils/[id]`, A05.2): details, photo, subjects (tick electives), guardians
  (add, edit, make primary, remove), brothers and sisters, the pupil's QR (their School ID)
  and the family QR, and "Withdraw" / "Reinstate". Status shows New / Active / Withdrawn;
  "New" means admitted this term.
- **Families**: pupils whose primary guardian has the same phone number are one family with
  **one family QR code** (for pick-up at the gate, used from S6). `/pupils/families` shows
  every family card with its QR; `/pupils/guardians` lists every guardian.
- **Photo**: take a photo or choose a file; the browser crops it square and shrinks it to
  about 100 KB before upload.
- **CSV import** (`/pupils/import`, A05.3): download the template, upload, **Check rows**
  (nothing is saved yet: Ready / Need fixing / Duplicates, with the row number and problem of
  every bad row), then **Import N ready rows**. Bad rows are never dropped silently: download
  them as an error CSV with a "problem" column, fix and upload again. Same name and date of
  birth as an existing pupil counts as a duplicate.
- **Staff** (`/staff`, A19.1): staff list with counts per category (Teaching, Administration,
  Gate & security, Drivers & support), Add staff and Edit (name, category, position, phone,
  email, status, optional link to a sign-in account). No pay fields.
- **Teacher assignments** (School setup → Teacher assignments, A03.4): class teacher per arm,
  and one teacher per subject per arm. A warning lists subjects with no teacher yet.
- **Classes and subjects** now shows Pupils and Class teacher per class (closes gap #31). An
  arm that still has pupils, or a subject that still has a teacher, cannot be removed.
- **Every change is audited**: pupil added/changed/withdrawn/photo/subjects, guardians, the
  import (counts), staff and assignments.

## What changed from the plan

- **CSV only** (your choice). Figma's ".xlsx" wording is logged as a gap; Excel can "Save as
  CSV".
- The per-row **"Fix"** button on the import check is not built: you fix rows in the error CSV
  and upload again (DESIGN-GAPS).
- **Staff pay fields** wait for payroll (your choice). The staff form is A19.2 without pay.
- Guardians, Families and QR, and the guardian / teacher-assignment forms have no Figma frames;
  they reuse the shared card, Table, Modal, Text Field and Checkbox (DESIGN-GAPS #34–45).

## Your answers that shaped this sprint

| Question | Your choice |
|---|---|
| Pupil fields and School ID | As proposed: WIS/2026/0413, continue from the highest number; house, transport and medical later |
| QR codes | Both: one family QR for pick-up, and each pupil's School ID as their own QR |
| Import format | CSV only |
| Staff | Staff list and Add staff, no pay |

## Not done / open

- ID cards (A05.6), enrollments, import history (A18.6), staff export: BACKLOG.
- Family QR regeneration (if a card is lost) and parent sign-in: later sprints.
- Tests and pages run against the remote Supabase database, so they are slow (see S2 notes).
