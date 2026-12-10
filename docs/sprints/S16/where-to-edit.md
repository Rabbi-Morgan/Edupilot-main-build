# S16 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Code format, batch size limit, how a paper is drawn, weak-topic line (50%), grace seconds | `src/features/practice/mock-rules.ts` | Pure functions; tested |
| Mock builder limits (5–100 questions, 240 minutes), live/draft, the learner's mock list | `src/features/practice/mocks.ts` | |
| Batches, stats, withdraw, redeeming a code, what a code unlocks | `src/features/practice/codes.ts` | Only the hash is stored |
| Starting, showing, saving and finishing an attempt; the timer; the tick | `src/features/practice/attempts.ts` | `finishAttempt()` marks and syncs |
| Result page numbers, progress, review rows, "My results" | `src/features/practice/results.ts` | |
| What is copied to the school | `src/features/practice/sync.ts` | Only linked pupils |
| Server actions for mocks and codes | `src/features/practice/mock-actions.ts` | |
| Countdown, auto-submit, tab-leave warning | `src/features/practice/ui/ExamClock.tsx` | The server decides; the clock only shows it |
| Learner pages | `src/app/practice/mocks/`, `exam/[id]/`, `results/`, `redeem/` | Figma Q04–Q06 |
| Practice team pages | `src/app/practice/team/mocks/`, `team/codes/` | Figma Q10 |
| Staff Practice results: who sees what, weak topics (3+), CSV | `src/features/mock-results/service.ts` | Figma A17.4 |
| Staff page and export | `src/app/(app)/results/practice/` | Menu link in `src/app/(app)/layout.tsx` |
| Parent's mock list | `src/app/(app)/parent/results/page.tsx` | `childMockResults()` |
| Styles | `src/features/practice/ui/practice.module.css`, `src/features/mock-results/ui/mock-results.module.css` | Colours from tokens.css |
