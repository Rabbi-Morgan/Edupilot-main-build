# S26 — Per-school web addresses: summary

Not in the original plan (S0–S25); added at the owner's request on 2026-12-13 ("extremely
important"): Figma P01 shows each school at its own address, and S19 had logged it as gap #163.

The owner's answers: the domain is `edu-pilot.net`; the shared address (`app.`) shows
"Find your school" and sends old links and sign-ins on to the school; the console and Practice
get their own addresses (`console.`, `practice.`); schools' own domains wait (BACKLOG); the
Owner can change an address and the old one forwards for 90 days.

Built:
- `src/proxy.ts` + `src/features/school-address/rules.ts`: which site a request is for, and the
  redirects between sites (no database). Switched on by `ROOT_DOMAIN`; without it nothing changes.
- A school's address: sign-in accepts only that school's people (and shows the school's name and
  colour); a cookie only counts at its own school's address; an unknown address says so; an old
  address forwards (root layout).
- The shared address: `/find-school` (search by name), and sign-in there hands the session to the
  school's address with a one-time 2-minute code (`src/features/auth/handover.ts`, `/handover`).
  Someone still signed in at the old address is moved the same way.
- Links in emails and pages use the school's address: invitations, resets, result links, the
  application form link, support requests; Practice resets and "Open Practice" use Practice's.
  Invitation, reset and result-link pages opened at the wrong address move to the right one.
- Console: the full address on the school list and detail, Add school shows it, and Change web
  address (owner only, audited `school.address_changed`, Administrators emailed).
- The setup commands print links at the right address.

Data: `sessions.handover_hash`; `platform_old_addresses` (central, RLS on, no grant). Migrations
0056 and 0057.

Hosting steps: `docs/operations/school-addresses.md`. Gaps: #163 (resolved), #195, #196.
