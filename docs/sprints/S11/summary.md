# S11 Parent portal: summary

Status: built; lint and types pass locally; tests run in GitHub CI. Details in where-to-edit,
acceptance and data-and-api.

## What was built
- Sign-in by emailed link for parents. A parent account (Parent group) is created the first time a
  guardian's email asks for a link. The link opens a page with a Sign in button, for everyone.
- Parent pages (mobile first, `/parent`): Home, Attendance, Results, Fees, Notices, More.
  Switch between children; report card print page `/print/child-card`; receipts.
- Fee block: results and result links show the balance and bank details instead of the card.
- Bank reference entry by the parent (a claimed payment the Accountant confirms).
- Update own phone and email (also the sign-in email); the office and the old address are told.
- Result links (`/results/links`): staff create one per pupil, copy or send on WhatsApp,
  revoke, unlock, re-issue. Public `/r/[token]` asks for the last four phone digits; locks
  after 5 wrong tries. Tables `result_links`, `result_link_events` (RLS, migrations 0024, 0025).
- Child's class teacher by name; bus route placeholder ("Not on a school bus") for S12.

## Browser QA (qa-demo school, dropped afterwards)
Parent account made on first request; two children switch; blocked child shows fee notice;
report card opens for the paid child; another child's card is 404; bank reference saved as
"Waiting for the school"; staff created 3 links; wrong digits counted; blocked link shows the
fee notice; re-issue withdraws the old link.
