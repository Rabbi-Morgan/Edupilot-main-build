# S16 — data and API

## Central practice tables (no school_id)
RLS on with no grant to `edupilot_app` (`drizzle/0031_s16_mocks_rls.sql`), read on the owner
connection, marked "CENTRAL PRACTICE DATA".

| Table | Purpose |
|---|---|
| practice_mocks | A mock paper: exam, subject, title, minutes, question ids in bank order, draft/live |
| practice_code_batches | A batch: unique name, exam, school (or none: Practice pack), label, valid until (Lagos day), withdrawn at, who |
| practice_codes | One code: sha256 hash (never the code), redeemed by, redeemed at |
| practice_attempts | One per learner and mock (unique): started, ends at (the timer), submitted, auto-submitted, question order, option order per question, tab leaves, score, total |
| practice_attempt_answers | Per attempt and question: chosen options (original positions) or typed answer, flagged, right or not |

## Tenant table
| Table | Purpose |
|---|---|
| mock_results | A linked pupil's finished mock, copied in the school's `withSchool` transaction: pupil, class arm, attempt id (unique), exam, subject, mock title, score, total, weak topics, tab leaves, minutes used, sat at. RLS policy copied from school_notes; edupilot_app may SELECT, INSERT, DELETE |

## Pages
| Route | Who | Figma |
|---|---|---|
| /practice/mocks | learner | none (DESIGN-GAPS) |
| /practice/exam/[id]?n= | learner, own attempt | Q04, Q04.m |
| /practice/results, /practice/results/[id] | learner, own attempts | Q05, Q05.m |
| /practice/redeem | learner | Q06, Q06.m |
| /practice/team/mocks | editor | none (Q08 panel adapted) |
| /practice/team/codes | editor | Q10, Q10.m |
| /results/practice | staff with report-card access; rows by class / subject | A17.4 |
| /parent/results (mock list added) | parent, own child | A11 |

## Route handlers
| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | /results/practice/export | same as the page | CSV of the rows the person may see |
| POST | /jobs/tick | scheduler (CRON_SECRET) | Now also finishes mocks whose time ran out (`mocksSubmitted`) |

## Server actions (`src/features/practice/mock-actions.ts`)
Learners: redeemAction, startMockAction, examAction (save, move, flag, submit), tabLeaveAction.
Editors (`assertEditor`): buildMockAction, mockStatusAction, deleteMockAction,
createBatchAction, revokeBatchAction.
