# S22 — Report cards revision

Goal (plan): the new report card set with the pupil photo and signatures. Figma A07.

Owner's answers (2026-12-13):

- Report cards have two signature spaces: the class teacher and the Director.
- Both signatures are frozen onto the cards when the class is approved (no new submit step).
- The report cards built in S8 are good: no new check against the Wakefield Excel workbook.

## Already built in S8 (the owner chose Figma's layouts then)

- Three layouts for scored classes: Classic (A07.3), With subject teacher comments (A07.3b),
  Landscape (A07.3c: subject groups, class average, highest mark, the pupil-vs-class chart).
- The early years rubric card (A07.18).
- The pupil photo on every card; layout chosen per class level.
- Kept: attendance with halves, no positions, PDF per pupil and per class, preview before
  approval, the fee block. S8 never had five layouts, so no migration of old choices is needed.

## Added in S22

- **My signature** (`/account/signature`, Results → My signature; Figma A07.22, A07.23): draw
  with a finger, pen or mouse, or upload an image; "How it prints" shows the line. Directors sign
  above "Head of School", score enterers above "Class teacher". Only you change your own; each
  change is a new row and an audit record.
- **Frozen at approval:** approving a class freezes the class teacher's signature and the
  Director's (the approver's own when they are a Director, else the Director who saved one most
  recently). Later changes do not alter approved cards; reopening removes the signatures.
- **On the cards:** the signature image sits on the line of every layout (Classic, With subject
  comments, Landscape, Early years), with the name beside the role. Before approval, or without
  a saved signature, the name prints as before.

Table `signatures` (tenant, RLS, SELECT and INSERT only, isolation test) and two columns on
`class_approvals`. Tests: `tests/s22-signatures.test.ts`. Gaps: DESIGN-GAPS #178, #179.
