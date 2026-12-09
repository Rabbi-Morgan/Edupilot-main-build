# S7 Results entry and approval — summary

Goal from the plan: teachers enter scores, authorised people approve.

## What you have now

- **Report schemes** (`/results/schemes`, Figma A07.4–A07.6): one scheme per level.
  - Primary starts as CA 1 (20), CA 2 (20), Exam (60). Junior and senior secondary start as
    CA 1–CA 4 (10 each) and Exam (60). Early years has no scores: it uses the rubric levels in
    School setup → Grading.
  - An Administrator can change the components (1–8, names up to 20 characters, max marks
    1–100), the grade bands and the pass mark. The components must add up to 100.
  - The first time anyone saves scores in a term, that level's scheme is **copied to the
    term**. Changing the scheme later does not change a term that already has scores.
- **Score entry** (`/results`, A07.8): each person sees only the sheets they may fill:
  - subject teachers see their assigned class and subject;
  - class teachers see every subject of their own arm, plus a **Class comment** row;
  - Administrators see everything.
  - Each row shows the status (Not started, Draft, Submitted, Approved) and how many pupils
    are scored.
- **Score sheet** (`/results/entry`, A07.1): one row per pupil who takes the subject. There is
  one box per component, plus a live total, grade and comment. The class average is at the
  bottom; there is no ranking.
  - Marks run from 0 to the component's max. Whole or half marks are allowed.
  - **Save draft** keeps unfinished work. **Submit for approval** needs every mark, then
    locks the sheet for the teacher.
  - Early-years sheets have a **rubric level and a comment for every pupil**.
  - A refused save keeps everything you typed and shows the reason.
- **Class teacher comment** (`/results/class-comment`): one comment per pupil for the class
  teacher's own arm.
- **Approval** (`/results/approval`, A07.2): one row per class arm, with "n of m subjects in",
  the class average and a status. The statuses are Not started, Missing subjects, Ready to
  approve and Approved. **Approve all ready** approves every complete class.
- **Class results** (`/results/approval/[arm]`, A07.12) shows:
  - every subject, its teacher, who submitted it and when, and its average;
  - **Approve**: only when every subject is in. Then "Approved by <name> · <date, time>".
  - **Reopen** with a required reason. Every subject goes back to its teacher as a draft.
  - the **approval history**: submitted, approved, reopened and edited, with who and when.
- **Head of School comment** (`/results/approval/[arm]/head-comments`): one per pupil.
  Writing it does not clear an approval.
- **Administrator edits**: an Administrator can change scores and comments even when they are
  submitted or approved. A change to an approved class **clears the approval** and adds
  "changed after approval" to the history. The class must then be approved again.
- **Audit**: every save writes the old and new marks per pupil. So do submit, approve, reopen
  (with the reason), comments, schemes and "approval cleared".
- For S8: `calc.ts` (`totalOf`, `bandFor`, `averageOf`) and `termScheme()` give the same
  totals and grades on the report card.

## Acceptance (from the plan)

- "Enter, submit, approve, reopen, edit and re-approve; the audit log shows each step." This
  is the "enter, submit, approve, reopen, edit and re-approve (acceptance)" block in `tests/s7-results.test.ts`, ending with "the audit log and the history show each step". Browser steps 5–8 in
  `acceptance.md` were done in the browser up to reopen.
- "Totals match a hand calculation on 5 sample pupils." This is the test "totals, grades and the class average match the hand calculation for 5 pupils".
  The same five pupils were checked on the live grid:

  | Pupil | CA 1 | CA 2 | Exam | Total | Grade |
  |---|---|---|---|---|---|
  | Amina | 18 | 17 | 52 | 87 | A |
  | Bayo | 15 | 14 | 44 | 73 | A |
  | Chiamaka | 12 | 13 | 38 | 63 | B |
  | Daniel | 10 | 9.5 | 30 | 49.5 | D |
  | Esther | 6 | 7 | 22 | 35 | F |
  | **Class average** | | | | **61.5** | |

## Your answers that shaped this sprint

| Question | Your choice |
|---|---|
| Schemes | One per level (early years, primary, junior secondary, senior secondary) |
| Approval | Subject in, class out: teachers submit a subject; an approver approves the whole class once every subject is in, or reopens it with a reason |
| Comments | Core three: subject comment, class teacher comment, Head of School comment |
| Who enters what | Subject teachers: assigned class and subject. Class teachers: every subject of their arm plus the class comment. Administrator: anything. Approve results (Director, Management): approve and Head of School comment |

## What changed from Figma

- Subject comments are a column on the score sheet, not a separate A07.9 screen (DESIGN-GAPS #63).
- Traits and homework (A07.10), the comment bank (A07.11), term scheme copies (A07.7), report
  generation (A07.13) and result links (A07.15–17) are not built (BACKLOG, S8, S11).
- There is no "Display and layout" tab on the scheme editor; that is S8 (#64).
- The permissions matrix gains a new "Edit any score or comment" row (#65).
- Schemes "apply to" a level, not to a chosen list of classes (#66).

## Not done / open

- **The automated tests ran in GitHub CI, not on this computer.** Windows Application Control
  blocks Vitest's native file
  `node_modules/@rolldown/binding-win32-x64-msvc/rolldown-binding.win32-x64-msvc.node`
  ("An Application Control policy has blocked this file"). Lint and type-check pass locally.
  The full suite, including `s7-results`, passed in CI on commit e622ed0 (Linux).
- **Speed**: on the dev database (about 1.5 s per round trip from here), a 5-pupil save took
  about 16 s and a page about 10–20 s. That is much slower next to the dev database than it
  would be in production, but measure it in S17.
- Scores are entered only for the **open term**. Past terms are read-only (BACKLOG).
