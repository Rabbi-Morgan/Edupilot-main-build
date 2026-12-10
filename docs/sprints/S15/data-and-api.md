# S15 — data and API

## Tables (central practice data: no school_id)
RLS is on with no policy and no grant to `edupilot_app` (`drizzle/0029_s15_practice_rls.sql`).
Only `src/features/practice/` reads them, on the owner connection, marked "CENTRAL PRACTICE DATA".

| Table | Purpose |
|---|---|
| practice_accounts | Learners (own sign-up, or linked pupils with school_id + pupil_id and no password) and editors. Password hash, failed tries, lock, chosen exam |
| practice_sessions | Signed-in devices (token hash, 30 days) |
| practice_tokens | One-time tokens: password reset (30 min; 24 h from the script) and the parent's link (5 min) |
| practice_formats | Exams and their category (national, international, school). Five seeded |
| practice_passages | Reading passages shared by questions |
| practice_imports | Numbered import batches with rows read, imported, errors, who |
| practice_questions | The bank: format, subject, topic, level, type, text, options, correct positions, accepted answers, explanation, passage, diagram, status, possible duplicate |
| practice_answers | A learner's latest answer per question, right or not |
| practice_reports | Pupils' "Flag question" (open until an editor checks it) |
| practice_school_links | Schools whose parents see "Practice" (paused_at = hidden) |

## Pages
| Route | Who | Figma |
|---|---|---|
| /practice/sign-in, /sign-up, /forgot, /reset?token= | public | Q01.1, Q01.m1, Q01.m2 |
| /practice | learner (editors → /practice/team) | Q02 |
| /practice/learn?subject=&topic=&q= | learner | Q03 |
| /practice/team → /practice/team/questions | editor | Q07 |
| /practice/team/questions/new, /[id] | editor | Q07 |
| /practice/team/formats | editor | Q08 |
| /practice/team/import | editor | Q09 |
| /practice/team/passages | editor | none (DESIGN-GAPS) |
| /practice/team/schools | editor | Q12 |

## Route handlers
| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | /practice/enter?token= | holder of a parent's one-time link | Signs the browser in as the pupil, then /practice; expired → sign-in |
| GET | /practice/image/[id] | signed in to Practice (learners: live questions only) | A question's diagram |
| GET | /practice/team/import/template | editor | The question CSV template |

## Server actions (`src/features/practice/actions.ts`)
Sign-in: signUpAction, signInAction, signOutAction, forgotAction, resetAction.
Learners: chooseFormatAction, answerAction, flagAction.
Parent portal: openPracticeAction (`portal.view`, own child only, school connected).
Editors: saveQuestionAction, setStatusAction, closeReportsAction, imageAction,
saveFormatAction, savePassageAction, checkImportAction, runImportAction, schoolLinkAction.
Editor services begin with `assertEditor(user)`.

## Command line
`npm run practice:editor -- you@example.com "Your Name"`: makes an editor and prints a
24-hour link to choose a password.
