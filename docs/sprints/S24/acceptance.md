# S24 — acceptance steps

Plan's acceptance: a renewal reminder is sent 60 days before; a support grant expires on time and
every view is logged; a failed backup raises an alert.

1. **Automated checks.** `npm run check`. `tests/s24-console.test.ts` covers the rules, the 60-day
   reminder (sent once, to the Administrators and the owner's copy), invoices and payments (Owner
   only), support access (grant, views logged, ends to the second, declined, ended early, other
   schools see nothing), backup alerts (failed run, 26 hours without a good one), hosting
   reminders, releases and roll back.

2. **Renewal reminder.** Console → Licences → a school whose renewal is 60 days away (or set
   `renews_on` so). Run the tick (in development it runs by itself). /dev/mail shows the reminder
   to the school's Administrators and the alert copy. The licence page says "Reminder sent".

3. **Invoice and payment.** On the school's licence page: Send invoice (amount), see the email
   and the printable copy; Record payment; the renewal date moves on a year. As Support, both are
   refused.

4. **Support access.** Console → Support access → New request (pupils list, 1 hour). Sign in to
   the school as its Administrator → Users and access → Support access → Grant. Back in the
   console, Open: the read-only list. The school's page lists the view. After the hour (or End
   now on either side) Open says "not open".

5. **Backup alert.** With `EDUPILOT_URL` and `CRON_SECRET` repository secrets set, a failed Backup
   run shows as Failed on Operations → Backups and drills and emails the alert recipients. By hand:
   `curl -X POST <app>/jobs/backup-report -H "Authorization: Bearer <CRON_SECRET>" -H "Content-Type: application/json" --data '{"kind":"nightly","ok":false,"detail":"test"}'`.

6. **Releases and hosting.** Stage v2.5.0, tick the steps, Release; Roll back. Add a hosting bill
   due in 5 days and a card expiring this month: the tick sends one reminder each.
