# S10 — data and API

## Tables added

All three are tenant-scoped (`school_id`), with row-level security (a copy of the `school_notes`
policy). They grant select, insert, update and delete to `edupilot_app`, and have
tenant-isolation tests in `tests/s10-notices.test.ts`.
- The tables are created in `drizzle/0022_s10_notifications.sql`.
- Grants, policies, the seed function and the two new permissions are in
  `drizzle/0023_s10_rls.sql`.

### messages (the queue and the delivery log)

| Column | Type | Notes |
|---|---|---|
| id, school_id | uuid | |
| type | text | notification type key (`absence`, `calendar_week_before`, `calendar_event_week`, `important_notice`, `invoice_issued`, `payment_confirmed`, …) |
| channel | text | email / sms / whatsapp |
| recipient, recipient_name | text | email address or phone digits |
| guardian_id, pupil_id, broadcast_id | uuid, null | what it is about (set null on delete) |
| subject, body, html | text | body is the plain text (and the SMS text) |
| dedupe_key | text, null | unique per school when set: the same message is queued once |
| status | text | queued / sending / sent / failed / skipped |
| attempts | integer | tries so far (at most 4) |
| next_attempt_at | timestamptz | when a failed one is due again |
| locked_at | timestamptz | when a run claimed it (reclaimed after 10 minutes) |
| last_error | text | the provider's refusal, or why it was skipped |
| sent_at, created_by, created_at | | |

### broadcasts (important notices)

| Column | Type | Notes |
|---|---|---|
| id, school_id | uuid | |
| title, body | text | 120 / 1000 characters |
| audience | text | all / levels / classes |
| targets | text[] | level keys or class arm ids |
| channels | text[] | email / sms / whatsapp |
| recipients | integer | parents reached |
| sent_by, created_at | | |

### messaging_channels (one row per school)

| Column | Type | Notes |
|---|---|---|
| school_id | uuid PK | |
| sms_enabled, whatsapp_enabled | boolean | off by default |
| api_key_encrypted | text | Termii key, AES-256-GCM with `SECRETS_KEY` ("v1:iv:tag:data") |
| sender_id | text | Termii sender ID |
| updated_by, updated_at | | |

## Columns added

| Table | Column | Type | Notes |
|---|---|---|---|
| school_profiles | absence_send_at | text, default '10:30' | when absence messages go out |

## Permissions added

| Key | Label | Default groups |
|---|---|---|
| `notices.send` | Send important notices | Administration, Director |
| `messages.view` | See the message log | Administrator, Director, Administration |

Delivery settings use `school.manage`. "Send absence notices" uses `attendance.view`.

## Environment variables added

| Name | Needed | Purpose |
|---|---|---|
| `CRON_SECRET` | production | `/jobs/tick` refuses calls without `Authorization: Bearer <CRON_SECRET>` |
| `SECRETS_KEY` | production, before saving a provider key | 32 random bytes in base64; encrypts provider keys. Never change it once keys are saved |
| `EDUPILOT_DEV_TICK=off` | optional, development | stops the minute-by-minute tick in `npm run dev` |

## Pages

| Path | Who | Purpose |
|---|---|---|
| /notices?sent= | `notices.send` or `messages.view` | Sent notices with results (Figma A14 Broadcast) |
| /notices/new | `notices.send` | New broadcast (Figma A14.d2 / A14.m2) |
| /notices/log?tab=&type= | `messages.view` | Queue and log: every message, failures, Try again |
| /setup/notifications | `school.manage` | Switches, plus the new channels and absence time card |
| /attendance/absentees | `attendance.view` | Now with the Caring message column and Send absence notices |

## Server actions (`src/features/notices/actions.ts`)

| Action | Permission | Audit record |
|---|---|---|
| sendBroadcastAction | `notices.send` | `broadcast.sent` |
| saveDeliverySettingsAction | `school.manage` | `messaging.settings_changed` (key never stored in the log) |
| sendAbsenceNoticesAction | `attendance.view` | `absence_notices.sent` |
| retryMessageAction | `messages.view` | `message.retried` |

## Route handlers

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET, POST | /jobs/tick | the scheduler, with `Authorization: Bearer <CRON_SECRET>` | Runs the tick for every school; returns counts. 503 without `CRON_SECRET`, 401 with a wrong one |

## For S11 (parent portal)

- `enqueue(tx, schoolId, rows)` in `src/features/notices/queue.ts` queues any new message type.
  Add the type to `notification-types.ts` first.
- `results_ready` has a switch but no sender yet: S11 queues it when result links go out.
