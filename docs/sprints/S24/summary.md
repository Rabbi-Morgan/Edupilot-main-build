# S24 — Console operations: summary

Goal (plan): the Owner manages renewals, controlled support access and platform health.

The owner's answers (2026-12-13):
- Support access: read-only pages in the console, granted by the school's Administrator, every
  view logged, ends by itself.
- Releases: a release log kept by hand (the deploy stays at the hosting provider).
- Hosting: bills and the card's expiry entered by hand; emailed reminders.
- Renewals: reminder to the school's Administrators 60 days before, copy to the owner; Send
  invoice by email with a printable copy; Record payment moves the renewal date on a year.
- Backups: the Backup workflow reports each run to the app; failures alert.

Built:
- Licences (P02): `/console/licences` (tiles, overdue banner, chips, Export list), a page per
  school with Send invoice and Record payment, all invoices, the printable invoice.
- Renewal reminders on the regular tick, once per renewal date.
- Support access (P03): requests, the read-only page per grant, the session log; the school's
  Access → Support access page (grant, decline, end now, what support viewed).
- Operations (P04): Last backup and Live release cards; tabs Backups and drills, Releases (stage,
  steps, Release, Roll back), Hosting and alerts (bills, card, alert recipients and switches,
  bank details for invoices, alerts sent).
- `POST /jobs/backup-report`; the Backup workflow reports hourly, nightly and drill runs.
- Alerts: failed backup, no good backup for 26 hours, renewals, hosting bills (7 days), card
  (30 days); each sent once (`platform_alerts`).
- Also: the gate names a staff card whatever the day (it checked for a school day first).

Data: see DATA-MODEL (S24). Migrations 0052 (tables), 0053 (RLS, grants, checks, settings row,
`renews_on` backfill). No new library.

Gaps: DESIGN-GAPS #166 (updated), #186–#190. Backlog: more support scopes, uptime, deploy from
the console, invoice PDFs with VAT.
