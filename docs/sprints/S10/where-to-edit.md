# S10 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| The absence message wording | `src/features/notices/absence.ts` → `absenceText()` | `short` is the SMS / WhatsApp text (keep under 160 characters) |
| Who gets an absence message | `absence.ts` → `notArrived()` and `queueAbsenceMessages()` | |
| The default send time (10:30) | `src/db/schema/school-profiles.ts` (`absence_send_at`) + a migration | Each school changes its own on School setup → Notifications |
| Reminder wording, the 08:00 start, "a week before" | `src/features/notices/reminders.ts` | |
| Notice wording and limits (title 120, message 1000) | `src/features/notices/broadcasts.ts` | Form: `ui/BroadcastForm.tsx` |
| Who a message goes to (primary guardian, all guardians) | `src/features/notices/recipients.ts` | |
| Retry times (5, 15, 60 minutes) and the number of tries (4) | `src/features/notices/queue.ts` → `RETRY_MINUTES`, `MAX_ATTEMPTS` | |
| How SMS / WhatsApp are sent (Termii), phone format | `src/features/notices/send.ts` | Another provider: a new branch in `realSender` |
| Which channels are open, the delivery settings form | `src/features/notices/channels.ts`; page `src/app/(app)/setup/notifications/page.tsx` | |
| Encryption of the provider key | `src/features/notices/secret.ts` | Key from `SECRETS_KEY` |
| What the regular run does | `src/features/notices/tick.ts` | Production URL: `src/app/jobs/tick/route.ts`; dev: `dev-ticker.ts` |
| Add a notification type | `src/features/setup/notification-types.ts` | It gets a switch automatically |
| The log page | `src/features/notices/log.ts`; `src/app/(app)/notices/log/page.tsx` | |
| Absentee page message column and button | `src/app/(app)/attendance/absentees/page.tsx` | |
| Menu | `src/app/(app)/layout.tsx` → "Notices" | |
| Default groups for the two new permissions | `edupilot_seed_school` in a **new** migration (copy `drizzle/0023_s10_rls.sql`) | Existing schools: the Permissions matrix |
