# S15 Exam practice: question bank and standalone app: summary

Status: built; lint and types pass locally; tests run in GitHub CI. Details in where-to-edit,
acceptance and data-and-api. S14 (promotion) is paused, not built: see `docs/sprints/S14/paused.md`.

## Owner's choices (asked 2026-12-10)
- **Where:** same codebase, under `/practice`, with its own sign-in, cookie, layout and tables.
- **Sign-in:** email + password as in Figma Q01, hashed with Node's built-in scrypt.
- **School link:** the parent presses "Practice" on a child in the parent portal.
- **Maths and import:** KaTeX for maths written between `$` signs; CSV import only.

## What was built
- **Central question bank** (no school_id: it belongs to the practice team, not a school).
  Row-level security is on with no grant, so the school app's restricted role cannot read it.
  - Question types: multiple choice, multiple answer, true/false, fill-in.
  - Maths in any text (KaTeX, rendered on the server), a diagram picture per question, and
    reading passages shared by several questions.
  - Every new or imported question starts In review; an editor makes it live.
- **Exam formats** with three categories: Nigerian national (BECE, WAEC, NECO), international
  (Cambridge Checkpoint) and school-level (Common Entrance), seeded and editable.
- **CSV import** (Figma Q09): template download → check rows → import.
  - Errors are listed with their spreadsheet row number and can be downloaded.
  - Text already in the bank is flagged "Possible duplicate of #n", held In review.
  - Each import is a numbered batch recorded with the editor's name.
- **Practice team pages** (`/practice/team`): question bank with stats and filters, question
  editor with a "how pupils see it" preview, exam formats, passages, import, school link.
  Editors are made with `npm run practice:editor`.
- **Learners** (`/practice`):
  - free sign-up, sign-in, lock after 5 wrong passwords for 15 minutes, and reset by email;
  - choose an exam, see progress per subject and "Continue practising";
  - practice mode with instant feedback: your answer, the correct answer and why;
  - flag a question for the practice team.
- **School link:** the practice team connects (or pauses) a school. Then every child card in
  the parent portal shows "Practice". One click makes a one-time link (5 minutes, works once)
  and the browser lands in Practice signed in as the child, with no second login. Only the
  pupil's name, class and school are shared.

## Out of scope (S16 or BACKLOG)
Mock exams, timer, codes and batches, Redeem code, results and review (S16); Users and
analytics; staff "Open Practice" page (A17); phone number sign-in; AI questions, essays and
school-contributed banks (plan: out of scope).

## Browser QA (qa-demo school, dropped afterwards; practice rows deleted)
- The editor set a password from the `practice:editor` link.
- A 9-row file imported: 8 valid, 1 "answer key missing" on row 10; a passage was reused by a
  later row. The bank then showed 8 In review.
- The preview rendered $\frac{3}{4}$ with KaTeX, and Make live worked.
- After connecting the school, the parent's "Practice" opened Practice as "Amina Okafor".
- She chose BECE, answered B, and saw "Your answer" in red, "Correct answer" C in green and
  the explanation. Checked at phone width.
- Fixed during QA:
  - Redirecting from the server action made Next.js fetch the one-time link on the server and
    spend it. The button now gets the link and opens it as a normal page load.
  - "Sign out" wrapped on phones.
