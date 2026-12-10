# S16 Exam practice: mock exams, codes and results to the school: summary

Status: built; lint and types pass locally; tests run in GitHub CI. Details in where-to-edit,
acceptance and data-and-api. The owner's answers are in `answers.md`.

## Owner's choices (asked 2026-12-10)
- **Codes:** the practice team issues batches of one-use codes (Figma Q10) and downloads them
  as CSV. No payment in S16.
- **Leaving the exam tab:** warn and record. The count shows with the result; the exam goes on.
- **Staff view:** a new "Practice results" page under Results (Figma A17.4), view only.
  Class teachers see their class, subject teachers their subjects, management every class.
  Parents see results on the parent Results page.
- **Order:** S16, then S14 (promotion), then S17.

## What was built
- **Mock builder** (`/practice/team/mocks`): pick exam, subject, name, number of questions and
  minutes. The paper is drawn from live questions, spread evenly over topics. A mock starts as
  a draft; an editor makes it live. A mock that someone has sat cannot go back to draft.
- **Codes and batches** (`/practice/team/codes`, Figma Q10):
  - a batch is for one exam, for a school or a Practice pack, valid until a date;
  - codes look like `EDU-7K2M-9QX4`; only a hash is stored, so the CSV is shown once;
  - stats: issued, redeemed, unused, expiring in 30 days; a batch can be withdrawn.
- **Redeem code** (`/practice/redeem`, Figma Q06): each code works once. Used, withdrawn and
  expired codes get a plain reason. A code unlocks every mock of its exam until the batch date.
- **Sitting a mock** (`/practice/exam/[id]`, Figma Q04):
  - the timer runs on the server (`ends_at`): refreshing or losing signal does not reset it;
  - question order and option order are shuffled for each pupil; one attempt per mock;
  - answers save on every move; flag for review; a question grid shows answered and flagged;
  - at 0:00 the page submits itself. If the page is closed, the next visit or the message
    tick (`/jobs/tick`) finishes it. Answers up to 30 seconds late still count (slow networks);
  - leaving the tab shows a warning and is counted.
- **Results and review** (`/practice/results/[id]`, Figma Q05): score, time used, flagged,
  unanswered, score by topic, progress against the pupil's own earlier mocks (never ranked),
  "Keep practising" the weakest topic, and every answer with the explanation.
- **Results to the school:** when a linked pupil (from the parent's Practice button) finishes,
  the result is copied into the school's `mock_results` table.
  - Parent: "Mock exams in Edupilot Practice" on the parent Results page.
  - Staff: `/results/practice` (Figma A17.4) with exams sat, average, pupils active, weak
    topics (3+ pupils) and a CSV export. Who sees which rows follows report-card access.
- **Outside pupils:** sign up free, redeem a code, sit mocks, see their results page and
  their Results list. Nothing is sent to any school.

## Out of scope (BACKLOG)
Paying for codes; schools issuing codes themselves (A17.1/A17.2); Users and analytics (Q11);
"Online · synced" and term filters on A17.4; rate limits on code redemption (S17 security
review).

## Browser QA (qa-demo school, dropped afterwards; practice rows deleted)
- The editor built Mock 1 (10 questions, 2 minutes) and Mock 2 (5, 15), made both live, and
  made a batch of 3 codes for the school. The CSV held 3 codes.
- As Amina (via the parent's Practice button): a code was accepted ("From QA Demo School,
  until 31 Jan 2027"); the same code again said "You already used this code".
- Mock 1: a refresh showed 0:52 left (server timer). One answer, one flag, one tab leave
  (banner shown). At 0:00 it submitted itself: "Submitted when the time ran out … You left
  the exam once", 1 of 10.
- Mock 2 at phone width (bottom tab bar), 5 of 5, submitted by hand; the answer picked
  last was kept.
- The parent Results page listed Mock 1. The class teacher's Practice results page showed
  Amina, Primary 4A, 10%, weak topics Fractions and Algebra.
- An outside pupil signed up: mocks locked; after a code, unlocked until 31 Jan 2027.
- Fixed during QA:
  - "Keep practising" named the strongest weak topic; it now names the weakest.
  - Progress said "Up 4 marks" across mocks of different lengths; it now says
    "Up from 10% to 100%".
