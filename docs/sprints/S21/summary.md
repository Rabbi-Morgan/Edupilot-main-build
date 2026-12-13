# S21 — Logo upload, pupil photo and ID cards

Goal (plan): schools brand themselves and print ID cards with a gate QR. Figma A03, A05.6.

Owner's answers (2026-12-13):

- A pupil's card carries the pupil's own gate QR ("PUPIL:…"), not the family QR, so a lost card
  is cancelled without touching siblings' cards. Family QR cards keep working.
- Pupil cards now; staff cards come with S23 (staff records and staff scans at the gate).
- Bulk photos: pick many photo files named by School ID; the browser shrinks each.
- Card prints are tracked (Printed, Not printed, Lost, reissued).

## Already built before S21

- School logo upload on School profile (S2), shown in the top bar and on report cards.
- Pupil photo on the pupil form: JPG or PNG up to 5 MB, at least 300 × 300 px, made 400 × 400
  under 120 KB in the browser, Take photo or Choose file (S3). The server refuses anything over
  200 KB (a 6 MB file is refused in the browser and again on the server).

## Added in S21

- **Pupil ID cards** (`/pupils/id-cards`, menu Pupils and families → ID cards): the three Figma
  designs (Classic, Bold, Landscape), front and back, with the school's logo, theme colour, head's
  name, the pupil's photo (initials without one), School ID, class, Valid to (the month the
  school year ends) and the gate QR. The school picks one design; every card follows it.
- **Printing:** Print (one pupil) or Print class issues the card the first time (a new random
  QR), counts the print and writes an audit record, then opens `/print/id-cards`: A4 at real
  card size (54 × 85.6 mm), fronts then mirrored backs for two-sided printing. "Print or save as
  PDF" gives the print sheet or the single card PDF (no PDF library, as for report cards).
- **Report lost:** cancels the card (the gate refuses its QR) and issues a new one ("Lost,
  reissued"), with an audit record.
- **Gate:** scanning a pupil card brings up that one child.
- **Bulk photos** under Import pupils: one result line per file.
- **Switch:** the Platform Console's ID cards switch turns the page, menu item and services off.

Table `id_cards` (tenant, RLS, grants, isolation test) and `school_profiles.id_card_design`.
Tests: `tests/s21-id-cards.test.ts`. Gaps: DESIGN-GAPS #175–#177.
