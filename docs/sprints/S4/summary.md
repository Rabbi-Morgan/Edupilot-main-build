# S4 Admissions — summary

Goal from the plan: "new pupils enter by registrar or online application."

## What you have now

- **Admissions** in the left menu (Pipeline, New application) and in the phone bottom bar,
  for anyone with "View applications".
- **Pipeline** (`/admissions`, Figma A11.d1 / A11.m1): three columns, **Received → Test
  scheduled → Admitted**, up to 25 cards each ("See all" for the rest). Filter chips with counts
  (All, Received, Test scheduled, Admitted, Declined) and a search by name, reference or phone.
  Declined applications are a filter, not a column. On a phone the same list shows as cards.
- **New application** (`/admissions/new`): the registrar types in a walk-in or phoned-in
  application: child (name, date of birth, gender, class applied for, previous school, home
  address), parent or guardian (name, relationship, phone, email), preferred start date.
- **Reference** `APP-<year>-<4 digits>`, e.g. **APP-2026-0001**. Numbers continue across years
  and two saves at the same moment never get the same number (a database lock, as for School IDs).
- **Application page** (`/admissions/[id]`, A11.d2 / A11.m2): details, stage, test date,
  test result and notes, and the buttons for the next step:
  - **Schedule test** — date and time of the entrance test or interview → *Test scheduled*.
  - **Admit** — pick the class arm (the arms of the class applied for come first) and the
    admission date → creates the **pupil** with a **School ID**, puts them in the **family**
    of any guardian with the same phone (or a new family with its QR), gives them their
    level's subjects → *Admitted*, with a link to the new pupil profile.
  - **Decline** — with an optional reason → *Declined*. **Reopen** puts it back to Received.
  - **Edit** while it is not yet admitted.
- **Warnings on the application page**: "This phone number is already on file" (the child
  will join that family) and "A pupil with the same name and date of birth already exists" (Admit
  is then refused, so a child cannot be admitted twice).
- **Online application form** (`/apply/<school>`, e.g. `/apply/wakefield`): public, no sign-in,
  **off until the school switches it on** in School setup → **Online applications**
  (`/setup/admissions`): on/off switch, a short welcome text, and the link to copy. The page
  shows the school's own name, logo, colour theme, motto and contact details (from the School
  profile). After sending, the family sees their reference number.
- **Spam protection without a CAPTCHA**: a hidden field that only scripts fill in (they are
  told "received" but nothing is saved), at most 3 applications per phone number per day and
  60 online applications per school per hour.
- **Every step is audited**: created, submitted online (by the guardian's name, source "Online
  application form"), updated (changed fields), test scheduled, assessment saved, admitted,
  declined, reopened, and the form switched on/off. Admit also writes the usual
  "pupil.created" record, noting the application reference.

## Acceptance (from the plan)

"An online application becomes an admitted pupil that appears in the S3 records with no
retyping": covered by a test (`tests/s4-admissions.test.ts`, "acceptance") and by browser
step 4–7 in `acceptance.md`.

## Your answers that shaped this sprint

| Question | Your choice |
|---|---|
| Statuses | The plan's four: Received → Test scheduled → Admitted or Declined; Declined as a filter |
| Documents card (Figma A11.d2) | Later — BACKLOG |
| Public form | Off by default, simple: `/apply/<slug>`, switched on in School setup, honeypot and limits, no CAPTCHA, no new library |
| Who manages | New "Manage admissions" for Registrar, Administrator and Administration; Director gets "View applications" only |

## What changed from Figma

- Figma's columns (New / Interview / Offered / Enrolled) and its Admissions submenu (Review
  queue / Entrance tests / Decisions) are replaced by the plan's four statuses and one pipeline
  page (your choice). Logged in DESIGN-GAPS #46.
- The public form, New application form, the Schedule / Admit / Decline windows and the
  Online applications setup tab have no Figma frames; they reuse the shared form fields, cards
  and Modal (DESIGN-GAPS #47–51).
- The Documents card is not built (BACKLOG).

## Not done / open

- Uploading documents (birth certificate, last report), application fee, online entrance
  test: BACKLOG / out of scope.
- Telling the family by email or SMS that they were admitted or declined: S10 notifications.
- An "Offered → Accepted" step before Admitted: BACKLOG, if schools ask for it.
- Tests and pages use the remote Supabase database, so they are slow (see S2 notes).
