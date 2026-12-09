# Backlog

Useful ideas that are out of scope for the sprint where they came up. One line each.

- Dark mode once Figma has a full dark variable set (DESIGN-GAPS #9).
- Pagination and Drawer components (DESIGN-GAPS #11), before S3/S7/S9 need them. (Tabs and Checkbox were built in S1.)
- Load the school theme (`data-theme`) from school settings (S2).
- Wire OfflineIndicator to real sync state (S6).
- Platform Console (cross-school admin) has no sprint; needs a deliberate cross-school data path.
- Staff and payroll (Figma A19) is "Later" in the plan.
- Consider Dependabot / `npm audit` in CI.
- Exclude `node_modules` and `.next` from OneDrive sync, or move the project out of OneDrive.
- Support access (A04.1 sidebar item): let Edupilot staff help a school with its consent; needs a deliberate cross-school path.
- **Conflict for S9:** Figma A04.2 says only Director and Accountant confirm payments; plan S9 says Administration, Management or IT confirm. Owner to decide before S9.
- Sessions "Place" column (geo-IP lookup) — DESIGN-GAPS #21.
- Turn on Resend (set `RESEND_API_KEY`, verify the sending domain) before any school goes live.
- Audit log: "Export log" (CSV), paging past 100 entries, filter by person or record type.
- School time zone setting so dates are not in the server's zone (not in S2 deliverables).
- Custom groups per school (the data model allows them; no screen yet).
- Dev database round trips to the Supabase pooler take 100–300 ms each, so pages take 2–4 s in dev; check latency again on the production host.

- Match the phone frames for Audit log (2049:1553) and Sessions (2049:323); S1 shows the desktop table scrolling sideways.
- Delete a class or a session (refuse if pupils, scores or invoices hang off it).
- Per-level grading schemes and early-years learning areas — S7 (start as copies of the school defaults).
- School theme on the sign-in and welcome pages (needs the school before sign-in, e.g. per-school URLs).
- "General settings" and "Integrations" setup pages (DESIGN-GAPS #30).
- Logo resizing/cropping, and a custom brand colour beyond the three Figma themes.
- Pupil ID cards (A05.6) and Enrollments view from A05.1.
- Import history (A18.6) and Excel (.xlsx) import (S3 is CSV only).
- Staff list export; staff pay fields (payroll).
- Pupil house, transport route, medical notes.
- Regenerate a family QR (lost card); guardian sign-in / parent portal link to the family.
- Fix bad import rows in place (Figma "Fix" button) instead of via the error CSV.
- Admissions documents card (Figma A11.d2): upload birth certificate, last report, photo.
- Application fee and online entrance test (out of scope in the plan).
- Tell the family by email/SMS when an application is received, scheduled, admitted or declined (S10 notifications).
- An "Offered → Accepted" step before Admitted, if schools ask for it.
- Admissions reports (applications per class, conversion) and export.
- Calendar: repeating events (Figma "Repeats"), "Send a notice when saved" (S10), an iCal feed parents can subscribe to, print/PDF of the term calendar.
- Calendar: "Online · synced" chip in the top bar (offline work, S6/S15).
- Calendar: reject an event with a reason (today an approver edits or deletes it).
- Gate: offline scanning that queues scans on the phone and sends them when back online (Figma A06 Gate / 4 Offline).
- Gate devices screen (Figma A06.6 / A06.m6): name and sign out each gate phone.
- Approved absence (Figma A06.12 / A06.m12): a parent's or office's reason that marks a day as excused.
- Class absentees screen for class teachers (Figma A06.9 / A06.m9).
- Absentees "Notice sent" / "Send absence notices" columns and buttons (S10 notifications).
- Measure the gate scan speed on a real mid-range phone against the production database (dev database is about 1 s per query).
