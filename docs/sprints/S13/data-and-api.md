# S13 — data and API

## Tables
None added or changed.

## Services changed
| Function | Change |
|---|---|
| `attendanceDay()` (`src/features/attendance/overview.ts`) | `totals.scanned`: pupils the gate saw arrive |
| `absenceStatusesIn(tx, day, pupilIds)` (`src/features/notices/absence.ts`) | The body of `absenceStatuses()`, for callers already in a transaction |

## New services (`src/features/dashboard/`)
| Function | Permission | Returns |
|---|---|---|
| `getHome(actor, now)` | sections by permission | Title, tiles, and each section the person may see |
| `schoolDay(actor, now)` | `attendance.view` | Today's attendance, gate scans, absentees with message status |
| `pupilNumbers(actor)` | `pupils.view` | Active pupils, joined since the term opened |
| `waitingItems(actor)` | each list by its own permission | Classes ready, calendar events waiting, new applications |
| `feeSummary(actor, now)` | `fees.view`, `payments.record` or `fees.override` (else null) | Term totals (only with `fees.view`), transfers waiting, revenue by level |
| `myTeaching(actor, now)` | `scores.enter` or `attendance.take` (else null) | Own registers, sheets, comments, own class absentees |

## Pages
| Route | Permission | Purpose |
|---|---|---|
| / | signed in (parents → /parent; gate only → /gate) | Home dashboard. Figma A01 Home (all roles) |

No server actions were added: every button opens the page where the work is done.
