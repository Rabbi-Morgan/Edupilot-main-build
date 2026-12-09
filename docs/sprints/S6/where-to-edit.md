# S6 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| What a scan-in / scan-out does | `src/features/attendance/gate.ts` → `recordGateScan` | Marks are written by `writeMark` in `shared.ts` (keeps the first arrival time) |
| Which codes the gate accepts | `gate.ts` → `findFamilyPupilIds` | Family card = `FAMILY:<token>`; otherwise a School ID (admission number) |
| Gate screen, camera, QR reading | `src/features/attendance/ui/GateScanner.tsx`, `ui/gate.module.css` | Scan loop every 200 ms; BarcodeDetector first, jsQR otherwise; offline message in `safely()` |
| What a tick on the register means | `src/features/attendance/register.ts` → `nextHalves` | Morning tick = whole day; Afternoon tab = afternoon only |
| Who may fill a register, and when it locks | `register.ts` → `ownArm`, `registerStatus` | Class teacher via `arm_class_teachers` → `staff.user_id` |
| Late time, end of day, time zone | School setup → Attendance (`src/app/(app)/setup/attendance/page.tsx`); rules in `settings.ts` → `dayHasEnded`, `isLate` | Clock maths: `clock.ts` |
| Mark names and day values (1 / 0.5 / 0) | `src/features/attendance/marks.ts` → `MARK_STATES`, `dayValue` | |
| Monitor numbers, absentee list, CSV | `src/features/attendance/overview.ts` → `attendanceDay`, `absenteesCsv` | Pages `src/app/(app)/attendance/page.tsx`, `absentees/` |
| Corrections rules and messages | `src/features/attendance/corrections.ts` → `correctAttendance` | Form `ui/CorrectionForm.tsx` |
| Attendance totals for reports | `src/features/attendance/totals.ts` → `attendanceTotals` | Open days only; halves counted |
| What counts as a school day | `src/features/calendar/open-days.ts` (S5) | Used through `assertOpenDay` in `shared.ts` |
| Who may do what | Pages: `requirePermission(...)`; services: `assertCan(...)` | `attendance.gate`, `attendance.take`, `attendance.correct`, `attendance.view` |
| Default groups for these permissions | `edupilot_seed_school` in a **new** migration (copy `drizzle/0014_s6_rls.sql`) | Existing schools: the Permissions matrix |
| Menu links, bottom bar, where people land | `src/app/(app)/layout.tsx` → `attendanceLinks`, bottom nav; landing in `src/app/page.tsx` | Setup tab: `src/features/setup/ui/SetupHeader.tsx` |
| Page styles | `src/features/attendance/ui/attendance.module.css` | Tokens only |
