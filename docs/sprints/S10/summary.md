# S10 Notifications — summary

Goal from the plan: messages go out reliably and cost-controlled.

## What you have now

- **A message queue with a delivery log.** Every message to a parent is first a row in the
  `messages` table, then it is sent.
  - A failed send is tried again after 5, 15 and 60 minutes. After the fourth failure it is
    marked **Failed**.
  - Every try is recorded on the row, so the queue is also the delivery log.
  - Nothing is queued twice: each message has a key such as "absence, this child, this day,
    email".
  - The S9 invoice and receipt emails now go through the queue too, so they get retries and
    appear in the log.
- **The regular run ("tick")** (your choice: no Redis). For each school it:
  - queues today's absence messages once the send time has passed;
  - queues calendar reminders;
  - sends everything due, including retries.

  How it is started:
  - **In development** it runs every minute inside `npm run dev`. The terminal says "Message
    tick: runs every minute".
  - **In production** a scheduler (Vercel Cron, or a crontab on the server) calls `/jobs/tick`
    every 5 minutes with the `CRON_SECRET`.
- **Channels.**
  - **Email** is always on.
  - **SMS** and **WhatsApp** go through the school's own **Termii** account (your choice). They
    stay off until the school enters its Termii API key and sender ID and ticks the channel.
    The key is stored encrypted (AES-256-GCM, `SECRETS_KEY`) and never shown again.
  - Outside production, SMS and WhatsApp never leave the computer. They appear in `/dev/mail`
    marked **[SMS]** or **[WhatsApp]**.
- **Absence messages** (your rule). On a school day, at the school's send time (10:30 by
  default, before 11:00), every pupil with no gate scan-in and no "present" tick for the
  morning gets one caring message. It goes to the guardian the school contacts first.
  - There is no message for normal attendance.
  - The **Absentees** page shows each child's message ("Sent 10:31", "Failed, retrying", "Not
    sent").
  - The Absentees page also has **Send absence notices**, to send them earlier than the send
    time.
- **Calendar reminders.** These go to every guardian of pupils at the event's levels, from 08:00
  school time:
  - **a week before** each approved event parents can see;
  - on the **Sunday of the event week**, one message listing all that week's events.

  An event approved less than a week ahead gets its reminder at the next run. Pending events
  send nothing.
- **Important notices** (Notices → New broadcast, Figma A14.d2), for Administration and the
  Director.
  - You give a title and a message, and choose who gets it: all parents, some levels or some
    classes. Email is ticked by default; SMS and WhatsApp can be ticked once they are on.
  - The preview shows how parents see it. When SMS is ticked, the page warns how many SMS parts
    each parent will cost.
  - **Notices** lists sent notices with how many were sent or failed.
- **Every type can be switched on and off per school** (School setup → Notifications, now
  called "Delivery settings" in the Notices menu).
  - A switched-off type queues nothing.
  - A message already queued when its type is switched off is marked "Not sent".
- **Queue and log** (Notices → Queue and log) shows every message, newest first.
  - The Administrator, the Director and Administration can see it.
  - Tabs: All, Failed, Waiting, Sent. You can also filter by type.
  - A failed message has a **Try again** button.
- **Audit**: recorded in the audit log:
  - delivery setting changes (never the key);
  - every notice sent;
  - "Send absence notices";
  - every "Try again".

## Your choices (this sprint)

| Question | Choice |
|---|---|
| How timed sends run | A URL a scheduler calls, with the queue in Postgres; the dev server runs it itself |
| Who gets the absence message | Pupils with no scan-in and no present mark at the send time |
| How much of "important notices" | Broadcast only (send now); two-way Messages, Templates and A16 Announcements later |
| SMS / WhatsApp provider | Termii for both |

## Not in this sprint

The following are in `docs/BACKLOG.md`:
- two-way Messages (A14.d1);
- message templates with editable wording;
- A16 Announcements with Director approval and drafts;
- notices to staff, bus routes or unpaid balances;
- in-app notices (they need the S11 parent portal);
- a test-send button;
- per-type channel switches;
- "Results ready" and "fee block warning" messages (S11).

## Checks

- `npm run lint` and `npm run typecheck` pass.
- `tests/s10-notices.test.ts` runs in GitHub CI. It covers the plan's three acceptance checks
  (one absence message before 11:00, a switched-off type sends nothing, a failed send retries
  and is logged), plus:
  - calendar reminders;
  - notices;
  - SMS with the encrypted key;
  - every permission;
  - tenant isolation for the three new tables.
- Browser check in a temporary school (dropped afterwards):
  - the office sent a notice to 3 parents (2 by email; one parent has no email);
  - the dev tick sent the week-before reminder for Friday's carol service;
  - "Send absence notices" emailed two families;
  - the Administrator turned on SMS with a test key;
  - the next press sent the third family an SMS;
  - the log listed every message, and the key was stored encrypted.
