# S10 — acceptance steps

Run these from the project folder. The expected results are under each step.

1. **All automated checks.** `npm run check`
   - Lint, type-check and every Vitest file pass.
   - `s10-notices` covers the plan's acceptance:
     - an absent pupil triggers one message before 11:00;
     - a switched-off type sends nothing;
     - a failed send retries and is logged.
   - **Vitest is blocked on this computer** by Windows Application Control. GitHub CI runs it
     on every push.

2. **Start the app.** `npm run dev`. The first time, this applies migrations 0022 and 0023.
   - The terminal shows "Message tick: runs every minute in development".
   - Administration, the Director and the Administrator see **Notices** in the menu.

3. **Delivery settings** (as the Administrator or the Director). School setup → Notifications:
   - The switches are listed first.
   - Below them is **How messages are sent**: the absence time (10:30), Send SMS, Send WhatsApp,
     the Termii sender ID and the API key.
   - Ticking SMS without a key is refused.
   - Saving with a key works, and the key field then says "Saved".

4. **Absence message.** On a school day, leave a pupil unscanned and not ticked present.
   - After the send time, within a minute in development, the guardian gets "<Name> is not at
     school today" (see http://localhost:3000/dev/mail).
   - Attendance → Absentees shows **Sent 10:3x** for that child.
   - The message does not repeat on later runs.
   - A pupil scanned in gets nothing.

5. **Send absence notices.** On Absentees, press **Send absence notices** before the send time.
   - Messages go at once.
   - Pressing it again says every family already has one.

6. **Switch off.** Turn off "Absence message" in School setup → Notifications.
   - The next day nothing is sent.
   - The Absentees page says absence messages are switched off.
   - Turn it on again.

7. **Calendar reminder.** Approve an event for parents 3 to 7 days ahead.
   - Within a minute (after 08:00) parents get "Coming up: <event>".
   - On the Sunday of that week, they get "This week at <school>" listing the week's events.

8. **Important notice** (as Administration). Notices → **New broadcast**:
   - Choose who gets it, give a title and a message, then **Send now**.
   - Notices lists it with "N sent".
   - Each parent's email (and SMS if ticked) is in /dev/mail and in Queue and log.

9. **Retry and log** (as the Administrator). Notices → **Queue and log**:
   - Every message shows with its result.
   - In production, a provider failure shows "Failed, retrying", then **Failed** with **Try
     again**.

10. **Production scheduler.**
    - Set `CRON_SECRET` and `SECRETS_KEY` on the server.
    - Call `POST /jobs/tick` every 5 minutes with `Authorization: Bearer <CRON_SECRET>`.
    - Without the header it answers 401.
