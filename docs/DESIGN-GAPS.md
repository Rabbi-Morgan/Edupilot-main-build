# Design gaps

Things the build needed that the Figma file "Edupilot | Product Design System" does not define.
For each: what was built instead, and what to design. Remove a row once Figma covers it.

| # | Gap | Found in | What was built meanwhile | Please design |
|---|---|---|---|---|
| 1 | No **Modal** component | S0 | `Modal` styled like the A08 "Confirm payment drawer" card (2030:242): surface, 24 px padding, radius lg, shadow lg, h3 title, 40% slate backdrop | Modal component with backdrop colour, widths, mobile behaviour (sheet vs centred) |
| 2 | No **Toast** component | S0 | `Toast`: Alert Banner layout on a white card with shadow md and a coloured icon, bottom-right (above bottom nav on mobile) | Toast component, position, close control, durations |
| 3 | No **Select** component | S0 | Native select with Text Field (2024:24) styling and chevronD icon | Select / dropdown component and its open menu |
| 4 | No **Table** component on the Components page | S0 | Built from the A02 "Gate devices" table (2046:413) | Table component: header, row hover, sort, selection, empty and loading states |
| 5 | No **AppShell** component; no mobile **menu button** | S0 | Sidebar (2025:3), top bar (2025:95), mobile header (2049:253), bottom nav (2049:262) assembled from screens; mobile header gets a menu button (sliders icon) that opens the sidebar as a drawer | Mobile drawer navigation and a menu/hamburger icon |
| 6 | No **hover** state for Nav Item, Status Chip, Table row | S0 | Nav Item hover = bg-subtle; others have none | Hover states |
| 7 | **Focus** state shown only on Text Field | S0 | Every focusable element uses `shadow/focus`; Button focus adds the ring | Focus state for Button, Nav Item, Select |
| 8 | **CTA text colour** (on accent orange) is not a Figma variable | S0 | `--color-accent-cta-text: #0f172a` from the S0 brief | Add `color/accent/cta-text` variable |
| 9 | **Dark mode** variables are partial (canvas, surface, border, text, success only) | S0 | Not implemented | Full dark set, including brand themes |
| 10 | No **Avatar** photo variant or sizes other than 40 px | S0 | Initials only; size prop | Photo avatar and size scale |
| 11 | **Pagination**, **Tabs**, **Checkbox**, **Drawer** appear on screens (2042:332, 2030:126, 2110:913, 2030:242) but not on the Components page | S0 | Not built (no S0 need) | Add them to the Components page before the sprints that need them (S3, S7, S9) |
| 12 | Focus ring colour is Indigo only in Figma | S0 | Derived from `--brand-primary` at 35% so Teal and Rose get a matching ring | Confirm, or add per-theme focus variables |
| 13 | Tabs and Checkbox were still not on the Components page in S1 | S1 | `Tabs` from the A08/A04 tab pattern (2030:126), `Checkbox` from 2110:913, `FilterChips` from the A04 chip rows; shown at `/dev/components` | Add Tabs, Checkbox and Filter chip to the Components page |
| 14 | **Permissions matrix** shows 5 groups; the plan has 11 | S1 | All 11 groups as columns (table scrolls sideways; capability column stays put) | Matrix layout for 11+ groups |
| 15 | No "View users and groups" row in the matrix | S1 | Added as its own row (`users.view`) so the Director can see everyone without managing | Confirm the row and its wording |
| 16 | No **Groups** page (plan: "Director can see every person in every group") | S1 | `/access/groups`: one card per group listing its members; added as a "Groups" tab | Groups page |
| 17 | No **Manage user** page (assign groups, turn account off/on) | S1 | `/access/users/[id]`: two cards, group checkboxes + Save, and a Turn account off/on button | Manage user screen |
| 18 | No **Invite user** modal | S1 | Modal with Full name, School email and group checkboxes | Invite user modal |
| 19 | No **no-access** screen | S1 | `/no-access` on the sign-in layout with a warning banner and "Go to my pages" | No-access / 403 screen |
| 20 | No **sign-out** control anywhere | S1 | Sign-out icon button in the sidebar role card (logout icon) | Sign-out placement (sidebar, avatar menu?) |
| 21 | Sessions table **"Place"** column needs a location lookup we do not have | S1 | Column left out; Device, Signed in, Last used, Status shown | Confirm dropping "Place", or choose a location source |
| 22 | Sign-in footer in Figma names the school, but the school is unknown before sign-in | S1 | "Powered by Edupilot" | Generic sign-in footer, or per-school sign-in URLs |
| 23 | Audit log **"Export log"** button | S1 | Not built (exports are later work) | — (design exists; build later) |
| 24 | Top bar **term chip** (A04.1) | S1 | Built in S2: brand chip "2026/27 · First term" when a term is open; nothing when none is | — (closed in S2) |
| 25 | No **"Manage school setup"** row in the A04.2 matrix | S2 | Added as its own row (`school.manage`), on for Administrator and Director by default | Confirm the row and its wording |
| 26 | No **bank account** fields on A03.1 | S2 | "Bank account" card under School identity: Bank name, Account name, Account number | Bank account card on the School profile |
| 27 | No **Grading** page inside School setup | S2 | `/setup/grading` tab: grade bands table copied from A07.6, rubric levels table copied from A07.20 | School default grading screen (or confirm reuse of A07.6/A07.20) |
| 28 | No **notification switches** page | S2 | `/setup/notifications` tab: one row per message type with the Figma checkbox, saved straight away | Notification settings screen (switch or checkbox?) |
| 29 | No forms for **New session**, **Edit dates**, **Add/Edit class**, **Close term** confirm | S2 | Shared Modal + Text Field + Select | Session, term-dates and class forms |
| 30 | A03.1 sidebar lists **General settings** and **Integrations** | S2 | Not built (no content defined); not in the menu | What these pages hold |
| 31 | A03.2 "Pupils enrolled" and A03.3 **Pupils / Class teacher** columns | S2 | Built in S3 on the Classes table (A03.2 "Pupils enrolled" still not shown) | — (closed in S3) |
| 32 | A03.2 **"View"** on a previous session | S2 | Not built: a closed session's terms are shown as a date range | Previous session detail |
| 33 | Logo has no place in the A01 sidebar or top bar | S2 | Logo shown on the School profile page only; used on documents from S7 | Where the school logo appears in the app |
| 34 | No **"Manage staff records"** row in the A04.2 matrix | S3 | Added as its own row (`staff.manage`): Administrator, Director, Administration | Confirm the row and its wording |
| 35 | No **Guardians** page or **Families and QR** page (sidebar links only) | S3 | Guardians: a table; Families: one card per family with its QR, guardians and children | Guardians list and Families screens |
| 36 | A05.3 import says **.xlsx** and has a per-row **Fix** button | S3 | CSV only (owner's choice); bad rows go to a downloadable error CSV, fixed and uploaded again | Confirm wording; Fix-in-place flow |
| 37 | No **Subjects** card or **Withdraw** button on the A05.2 profile | S3 | Subjects card with checkboxes; Withdraw / Reinstate button in the header | Subjects and status on the pupil profile |
| 38 | A05.2 tabs **Family / Attendance / Results / Documents** and **Print profile** | S3 | Not built (their data arrives in later sprints); family shown on the profile | — (build with S5/S7) |
| 39 | A05.2 shows **Transport route** and **House** | S3 | Left out (owner: later) | — |
| 40 | No **guardian add/edit** form | S3 | Modal with name, relationship, phone, email, primary contact | Guardian form |
| 41 | A19.2 Add staff has **pay** fields | S3 | Staff form without pay (owner's choice; payroll later). S23: pay is entered by the Accountant under Payroll, as A19.2's "Pay is added separately" banner says | — |
| 42 | No **Assign teacher** form on A03.4 | S3 | Modal: teacher, class-teacher arms, subject with arm checkboxes, remove chips | Assign teacher form |
| 43 | **Pagination** on A05.1 is not a component | S3 | Previous / Next with "Page 2 of 8" | Pagination component |
| 44 | No **photo capture/crop** screen | S3 | Take photo / Choose file; cropped square in the browser | Photo picker |
| 45 | A05.1 **"Enrollments"** and A05.6 **ID cards** | S3 | Enrollments not built (BACKLOG); ID cards built in S21 | — |
| 46 | A11 uses **New / Interview / Offered / Enrolled** columns and a Review queue / Entrance tests / Decisions submenu | S4 | The plan's Received / Test scheduled / Admitted columns, Declined as a filter, one Pipeline page (owner's choice) | Update A11 to the four statuses |
| 47 | No **public online application form** or thank-you page | S4 | `/apply/<slug>`: school logo, name and theme, the shared form fields, reference shown after sending | Public application form (desktop and phone) |
| 48 | No **New / Edit application** form | S4 | Card with the shared Text Field, Select and Date fields: child, class applied for, guardian, start date | Application form |
| 49 | No **Schedule test / Admit / Decline** windows | S4 | Modals: date-time; arm and admission date; reason | The three windows |
| 50 | No **Online applications** setup tab | S4 | School setup tab: on/off, top-of-form line, copy link | Setup tab |
| 51 | Permissions matrix has no **View applications / Manage admissions** rows in Figma A04.2 | S4 | Two rows added by the catalogue | Matrix rows |
| 52 | A11.d2 **Documents** card | S4 | Not built (BACKLOG, owner's choice) | — |
| 53 | A13 menu **Approval** has no frame | S5 | List of pending events with Approve per row and Approve selected | Approval queue |
| 54 | A13 menu **Import** has no frame | S5 | The A05.3 pupil-import steps: Upload (.csv or .ics) → Check events → Import | Calendar import |
| 55 | No **Open days** screen ("calendar not used" mode) | S5 | Month grid where each day is a toggle; read-only when open days come from the calendar | Open days |
| 56 | No School setup **Calendar** tab | S5 | Card with "Use the calendar for open days" | Setup tab |
| 57 | A13.d2 **Repeats** and **Send a notice when saved**; event types differ from the plan | S5 | Last day field instead of Repeats; no notice (S10); Figma's five types (owner's choice) | — |
| 58 | Permissions matrix has no **See staff calendar / Manage calendar / Approve calendar events** rows | S5 | Three rows added by the catalogue | Matrix rows |
| 59 | A06 Gate has no **family list** frame (scan → tick children → Arrived / Leaving) | S6 | Dark gate screen with one checkbox row per child, all ticked, Arrived (n) / Leaving (n) / Cancel | Gate family step |
| 60 | No School setup **Attendance** tab (time zone, Late after, School day ends at) | S6 | Card with a time-zone select and two time fields | Setup tab |
| 61 | A06.5 **Send absence notices** button, gate **Devices** card; A06.8 notice columns | S6 | Left out (S10 notices, devices in BACKLOG) | — |
| 62 | Permissions matrix has no **Scan at the gate / Correct attendance / See attendance and absentees** rows | S6 | Three rows added by the catalogue | Matrix rows |
| 63 | A07.9 **Subject comments** is its own screen | S7 | Comment column on the score sheet (A07.1) | — |
| 64 | A07.5 scheme editor **Display and layout** tab | S7 | Left out (report layout is S8) | — |
| 65 | Permissions matrix has no **Edit any score or comment** row | S7 | Row added by the catalogue | Matrix row |
| 66 | A07.4 schemes **Applies to** chosen classes | S7 | One scheme per level (owner's choice); the list shows the level | — |
| 67 | A07.1 shows one teacher per sheet; a subject with no assigned teacher has no design | S7 | "Not assigned" in the teacher column; the class teacher fills it | — |
| 68 | No **Head of School comment** screen | S7 | Same layout as the class comment, one row per pupil, from the class approval page | Head comments |
| 69 | No frame for the **Report card** settings of a level (layout, subject groups, grade only) | S8 | Card under the scheme editor: layout choices, then a Subject / Group / Grade only table | Report card settings |
| 70 | A07.13 layout tabs **Classic / Detailed / Compact** and **Generate reports** | S8 | Layout is set per level and shown as a column; Print class per approved class; term picker | — |
| 71 | A07.14 **Generation queue** | S8 | Not built: cards render when opened (owner's choice; BACKLOG) | — |
| 72 | A07.3c page 2 **Effective traits** and **Homework rating**; its grade key box disagrees with its grade chips | S8 | Traits and homework left out (BACKLOG); the grade key prints the term's real bands | — |
| 73 | Plan's **popular (coloured)** and **normal** layouts have no frames | S8 | Not built (owner's choice: Figma's four layouts) | Two layouts |
| 74 | Permissions matrix has no **Print report cards** row | S8 | Row added by the catalogue | Matrix row |
| 75 | No frame for the class's report card list (pupils with Open card) | S8 | Table: pupil, days present, average, grade, Open card / Preview | Class report cards |
| 76 | No frame for **Add / Edit fee item** (A08.4 shows the list only) | S9 | Form with the brief 14.1 fields: name, category, amount, billed, applies to, status, fee block and instalments ticks | Fee item form |
| 77 | A08 sidebar **Adjustments** and **Instalment plans** pages | S9 | Both are forms on the invoice page; Fees menu has Invoices, Payments to confirm, Receipts, Fee items | Two list pages |
| 78 | A08 header **Export statement**, top search bar and **Record payment** button | S9 | Search on the invoice tabs; Record payment on each invoice; export in BACKLOG | — |
| 79 | A08 Confirm panel **transfer proof** file | S9 | Not built (BACKLOG) | — |
| 80 | A08.2 **Send reminder** | S9 | Not built (S10 messages, BACKLOG) | — |
| 81 | A08 banner "Only the Director can lift a block" | S9 | Owner's choice: Administration, Accountant and Director; banner text says so | Banner text |
| 82 | No frame for **lifting the fee block** (reason, last day) or the invoice's block states | S9 | Banner on the invoice (on / applies from / lifted / instalments / paid) and a fold-out form | Override form |
| 83 | No frame for **fee settings** (weeks before the block, days until due) | S9 | Card under the fee item list | Fee settings |
| 84 | No frame for **Issue invoices** | S9 | Card on Fees for the Accountant and the Director | Issue invoices |
| 85 | Permissions matrix has no rows for **Set up fee items**, **Override the fee block**, **Record payments** | S9 | Rows added by the catalogue | Matrix rows |
| 86 | A08.2 block note says unpaid balances "stop gate release" | S9 | The brief's rule: results are hidden, gate is not touched | Note text |
| 87 | No parent screen to enter the bank reference before A09 (S11) | S9 | Staff record it (owner's choice) | — |
| 88 | A14.d1 / A14.m1 **Messages** (two-way conversations) | S10 | Not built: not in the plan (BACKLOG) | — |
| 89 | A14 menu **Templates**, **Delivery settings**, **Queue and log** have no frames | S10 | Delivery settings: a card on School setup → Notifications; Queue and log: table with tabs (A06.8 log style); no templates | Three pages |
| 90 | A14.d2 audiences **All staff**, **Route 3 parents**, **Unpaid balances**; **In app** channel; **Save draft** | S10 | All parents / levels / classes; email, SMS, WhatsApp; Send now only (BACKLOG) | — |
| 91 | A14.d2 **SMS credits** banner (credits left) | S10 | Text under the message: SMS parts per parent | Credits source |
| 92 | No frame for the **sent notices list** | S10 | /notices table: title, sent to, channels, result, sent by, date | Sent list |
| 93 | A06.8 **Notice not yet sent / Excused** tiles, **Sent by** column, **Caring-message log** section | S10 | "Messages sent" tile, Caring message column with time; log on Notices → Queue and log; no excused (approved absence in BACKLOG) | — |
| 94 | A16 **Announcements** (list, new, approval) | S10 | Not built: important notices are A14 Broadcast (owner's choice) | Confirm A16's sprint |
| 95 | Permissions matrix has no rows for **Send important notices**, **See the message log** | S10 | Rows added by the catalogue | Matrix rows |
| 96 | No frame for the **public result link page** (digits, locked, expired, withdrawn, fee notice) | S11 | Small centred card per state with the school name | Viewer states |
| 98 | No frame for **More / Profile** (contact details, children's teachers, bus route) | S11 | Card list in A09 style | More page |
| 99 | No frame for the **parent Notices list** | S11 | Card list with title and date | Notices list |
| 100 | A09 **Practice** card, **Messages** tab, **Upload proof** | S11 | Not built (BACKLOG); tabs are Home, Attendance, Results, Fees, More | — |
| 101 | A07.16 shows **Second check** as a choice | S11 | Always the last four phone digits | Field |
| 102 | A07.m3 phone layout of the report card | S11 | A4 card, scrolls (BACKLOG) | Phone card |
| 103 | Permissions matrix has no rows for **Use the parent portal**, **Create and share result links**, **See and revoke result links** | S11 | Rows added by the catalogue | Matrix rows |
| 104 | No frame for **Add route**, **Add stop**, or the **add / edit bus** and **add / edit driver** forms | S12 | Card forms under the tables (A12 style); route edit on the route page | Four forms |
| 105 | A12.d2 says pupils are "billed the Route 3 fee"; the brief bills **per zone** | S12 | Zone fee; route page shows each stop's zone | Wording |
| 106 | A12.d1 **Unassigned · Asked for transport** tile | S12 | "Seats free" tile; requests not modelled (BACKLOG) | — |
| 107 | A12.d2 stops are **dragged** to reorder | S12 | ↑ / ↓ buttons | — |
| 108 | A12.d4 "Licence expiry is checked each week" | S12 | Shown on the page as a chip per driver; no weekly email (BACKLOG) | — |
| 109 | A12.d6 class teacher's **own pupils** view | S12 | Not built (BACKLOG) | — |
| 110 | No frame for the **mid-term rule** setting | S12 | Card on the zones page, for fee setters only | Setting |
| 111 | Permissions matrix has no **transport** rows | S12 | Rows added by the catalogue | Matrix rows |
| 112 | A01 Director **Export report** button and top **search bar** | S13 | Not built (BACKLOG) | — |
| 113 | A01 Director "Fees collected · **72% of term target**" | S13 | Share of billed this term (owner's choice) | Target setting |
| 114 | A01 Director "Today at the gate": **Gate devices**, **Online · synced** | S13 | Scanned in, late arrivals, not yet scanned only | Device status |
| 115 | A01 Administrator tile **Unconfirmed after 11:00** | S13 | "Notice not yet sent" (same count, Officer frame wording) | Wording |
| 116 | A01 Officer **Approvals waiting · 4 results** | S13 | Administration has no results permission: tiles show calendar drafts and payments; results only for those who can open Results → Approval | — |
| 117 | A01 Class Teacher **Absent after 11:00** with **Send message** | S13 | "Absent from my class today" with the message status; the office sends | Teacher send |
| 118 | A01 Accountant term revenue by **Primary 1 to 3 / 4 to 6** | S13 | By school level (Early years, Primary, Junior, Senior) | Class groups |
| 119 | A01 Accountant **Confirm** button on each row | S13 | Opens the invoice, where the amount is confirmed | — |
| 120 | A01 phone frames (stacked cards) | S13 | Tiles two across; tables scroll sideways | Phone cards |
| 121 | A01 Administrator sidebar **Announcements**, **Practice Link**, **Data Centre** | S13 | Existing menu (S10 Notices; S15 practice) | — |
| 122 | A01 Subject Teacher **Comments 0 of 3** meaning | S13 | Sheets where every pupil has a subject comment | — |
| 123 | Q01 **Email or phone** and "Reset by email or SMS" | S15 | Email only | Phone sign-in |
| 124 | Q02 **Next mock exam**, **Recent mock exams**, top bar **Mock exams**, **Results**, **Redeem code** | S15 | Built in S16 | — |
| 125 | Q03 **Change topic** button | S15 | Topics list on the left (chips on phones) | — |
| 126 | Q07 **Production** chip and the bell in the practice team top bar | S15 | Not shown | — |
| 127 | Q07/Q08/Q09 practice team menu: **Codes and batches**, **Users and analytics** | S15 | Not built (S16 / BACKLOG); **Passages** added (no Figma frame) | Passages page |
| 128 | Q08 exam format detail (sections, timing, paper layout) | S15 | Name, category and class only; paper layout is the S16 mock builder | S16 |
| 129 | Q09 "Possible duplicates **held**" | S15 | Imported In review and marked "Possible duplicate of #n" | — |
| 130 | Q12 **Last sync**, **Code batch**, **Pending** status | S15 | Pupils linked, active this week, Linked / Paused / Not connected | S16 codes |
| 131 | A09 **Practice** card on the parent home | S15 | A "Practice" link on each child card | Practice card |
| 132 | A17 Practice Link pages in the school app | S15 | Not built: the parent opens Practice from the child card (owner's choice) | S16 / BACKLOG |
| 133 | Question editor page (no Figma frame: Q07 shows only the list) | S15 | Built from existing components: preview, form, status buttons, diagram upload | Editor frame |
| 134 | No frame for the learner **Mock exams** list | S16 | Q02 mock cards in a grid, with locked / unlocked / done chips | List frame |
| 135 | No frame for the practice team **mock builder** | S16 | Q08 "paper layout" panel as a form beside the mock table | Builder frame |
| 136 | Q05 has no **tab-leave** note | S16 | Info banner "You left the exam N times" and the same line on the result | — |
| 137 | A17.1 / A17.2 / A17.3 (schools issue codes, Open Practice) | S16 | Not built: the practice team issues codes (owner's choice) | BACKLOG |
| 138 | A17.4 **Online · synced** and **This term** filter | S16 | Not built | BACKLOG |
| 139 | A17.4 weak topics "seen in **10+** pupils" | S16 | 3+ pupils | — |
| 140 | Q11 **Users and analytics** | S16 | Not built | BACKLOG |
| 141 | Q04.m phone exam: no bottom navigation shown | S16 | Learner tabs become a bottom bar on phones (not on the exam page) | — |
| 142 | Q05 progress "**Up N marks**" | S16 | "Up from 10% to 100%": mocks can have different lengths | — |
| 143 | Q06 hint "Codes have **8** letters…" vs the sample code | S16 | Codes are EDU + 8 letters and numbers, as the sample | — |
| 144 | A10 sidebar **Rules** and **History** pages | S14 | No frames: built with the existing card and table components | — |
| 145 | A10.d2 changing an outcome (form with reason) | S14 | No frame: a "Change" disclosure in the row with outcome, reason and arm | — |
| 146 | A10.d1 **Save progress** button | S14 | Not built: every change saves at once | — |
| 147 | A10 "Online · synced" status | S14 | Not built (as #138 in S16) | BACKLOG |
| 148 | A10.d2 dragging pupils between arms | S14 | A select of the next class's arms per pupil | BACKLOG (bulk moves) |
| 149 | A10.m1, A10.m2 phone layouts show pupil cards | S14 | The desktop table scrolls sideways inside its card on phones | BACKLOG |
| 150 | Past results on the pupil record | S17 | A card after Subjects with one expandable row per session and term (subject, score, grade, comment, average) | Past results block on A05 Pupil profile |
| 151 | A18.4 Import: match columns | S17 | Not built: the file must use Edupilot's template columns | — (BACKLOG) |
| 152 | A18.1 Data Centre overview, A18.8 Export, A18.7 Import fees | S17 | Not built: the menu goes straight to Import and Import history | — (BACKLOG) |
| 153 | A18.3 upload accepts .xlsx | S17 | CSV only, with "Save as CSV UTF-8" help | — (BACKLOG) |
| 154 | "Too many tries" message (rate limits) | S17 | The form's usual error line | Error state for sign-in and result-link pages |
| 155 | Password screens for staff and parents: sign in with password, Set your password (invitation), Forgot password, Reset password, Account → Password | passwords | A02 layout with the Practice Q01 password fields; "First time? Use the invitation link" note | Staff/parent versions of A02 with password, set-password and reset frames |
| 156 | Account statuses Locked, Invitation expired, Not invited yet on Users (A04.1) | passwords | Existing chip tones (danger, warning) | Chip styles for these states |
| 157 | Add user modal: username field and "Email the invitation now"; Send invitation card on a person's page; go-live buttons | passwords | Shared Modal, Input, Checkbox, ActionForm | Add user and invitation frames |
| 158 | Collapsed sidebar (72 px, icons, tooltips, logo mark), collapse / expand button, module rows that open and close | app shell | Owner's written spec; chevron-left and menu icons drawn to match the Figma icon set | Collapsed sidebar frame and toggle states |
| 159 | School logo or initials tile before the school name in the top bar; menu button in the top bar between 768 and 1023 px | app shell | Owner's written spec; brand colour tile with white initials | Top bar with logo, tablet top bar |
| 160 | Users and Staff lists: search on Staff, Previous / Next under both lists, "x still waiting to go out" under Invite everyone waiting; Groups cards: "See all N in Users" | large schools | The pupil list's search and pager; text link | Pager and search on A04.1 and A19.1; long group card |
| 161 | Platform Console sign-in, "choose your password" and (S19) two-step pages | platform console | The A02 / Q01.1 two-panel sign-in layout with console wording (`/console/sign-in`, `/console/password`) | Console sign-in, QR set-up, code and recovery-code frames |
| 162 | P01 Schools: Licence and Renews columns, "Renewals due in 60 days" and "Open support sessions" cards | platform console | Status column and Added date; Onboarding and Suspended cards; S19 adds status filter chips, search and Import schools | Nothing new: built when licences (P02) and support access (P03) are built |
| 163 | P01 web address shows `<slug>.edupilot.app` | platform console | **Resolved in S26**: each school at `<slug>.edu-pilot.net` (the owner's domain), shown in full in the console | — |
| 164 | **Closed by S19** (steps 2 and 4 built). P01.2 Add school steps 2 Licence and 4 Import data | platform console | Steps 1 School and 3 Administrator on one page; greyed "(later)" chips; summary shows "Licence: not set up yet" | Nothing new: built with P02 and with a console import |
| 165 | **Closed by S19** (P01.6, P01.7 designed and built). School detail on desktop and the Suspend control | platform console | `/console/schools/[id]`: status, counts, Administrators table, Suspend / lift card with a danger button | Desktop school detail with suspend and its confirmation |
| 166 | P04 Uptime, Last backup, Live release, Open incidents cards; Releases table; Roll back / Release buttons; Backups, Releases, Feature switches, Hosting and alerts pages | platform console | Database, Errors 24 h, Errors 7 days, Services cards; Services table (database, message tick, email); "Server errors, last 7 days" list from `app_errors` | **S24**: Last backup and Live release cards, Backups / Releases / Hosting and alerts tabs built (#190). Uptime and Open incidents still not recorded; Feature switches stay on each school's page (P01.8) |
| 167 | Console sidebar items Licences, Support access, Platform audit, Data and erasure; mobile bottom tabs Licences, Support, More | platform console | Left out until built; bottom tabs Schools, Add school, Operations | Nothing new |
| 168 | Console sidebar active sub-item: P01 uses a translucent white row, P01.2 a white row with indigo text | platform console | Translucent white row everywhere (P01) | Pick one |
| 169 | Two-step sign-in pages (set-up with QR code and recovery codes; code entry) and the "School suspended" page | S19 | The A02 sign-in layout (`/console/two-step`); the No access page layout (`/school-suspended`) | Two-step and suspended frames |
| 170 | P01.3 step 3 primary button "Send invitation" | S19 | "Continue": the plan says nothing is written until Create school, and the invitation goes then (P01.5 says so too) | Rename the button |
| 171 | P01.4 Import data: "up to 5,000 rows", Import mode and Duplicate rule as fields, "Finish and create school" | S19 | Up to 2,000 rows (the pupil import's limit); mode and rule shown as fixed text (check now, import later; skip existing admission numbers); Continue goes to Review. The file waits on Pupils → Import as a banner with a download (no frame) | Agree the limit; frame for the waiting file on Pupils → Import |
| 172 | P01.2 Licence: "Invoice is created on Continue"; "school can sign in after you mark the licence as paid"; web address as `<slug>.edupilot.app` | S19 | Licence saved with the school; no invoice, sign-in not tied to payment (S24); the web address is the slug (#163) | Built with P02 in S24 |
| 173 | P01.6 "Request support access" button; Renewal due status and "Reminder sent 60 days before" | S19 | Privacy card text only; licence card without reminders | P03 and P02 (S24) |
| 174 | P01.9 Import schools: no Administrator name column | S19 | Optional "Administrator name" column; without it the account is called "School Administrator" | Add the column to the frame |
| 175 | A05.6 ID cards: not in the A05.1 sidebar; no "Report lost" action (the list shows "Lost, reissued"); no class picker; "Blue house" on the card | S21 | "ID cards" added under Pupils and families; a Report lost button cancels the card's QR and issues a new one; a Class select above the list; no house field yet (BACKLOG), the class alone is printed | Add the menu item, lost-card action and class picker to the frame |
| 176 | Bulk pupil photos (plan S21 "photo in import"): no frame | S21 | A "Pupil photos" card under Import pupils: choose many files named by School ID, a result line per file | Frame for bulk photos |
| 177 | A05.6 print sheet and single-card PDF: no frame | S21 | `/print/id-cards`: A4, real card size, 9 portrait or 8 landscape per side, fronts then mirrored backs for two-sided printing; Print or save as PDF | Frame for the print sheet |
| 178 | A07.22 / A07.23 My signature: not in the A07 sidebars; Save signature and Cancel in the header; class teacher's signature "added when you submit a class for approval" | S22 | "My signature" under Results; Save signature beside Clear and Upload image (no Cancel: nothing is saved until Save); both signatures are frozen when the class is approved (owner's choice: no class-level submit step) | Add the menu item; agree the wording |
| 179 | A07.23: who signs above "Head of School" when Management approves | S22 | Two spaces, the class teacher and the Director (owner's choice): the approver's own signature when they are a Director, else the Director who saved one most recently | — |
| 180 | A19.2 Add staff: First name / Last name, a Position select, Take photo | S23 | One Full name field (as S3, staff have one name), Position typed (Class Teacher, Gate officer…); photo by Take photo or Choose file as for pupils; Sign-in role (Administrator only) sends the S18 invitation; Staff ID "WIS-S-0049" given on save | Agree the name fields |
| 181 | A19.3 Staff profile (pay, documents) | S23 | Not built: `/staff/[id]` opens the edit form; pay is on Payroll → Pay structure | Later sprint |
| 182 | A19.4 "Basic salary only: net pay equals basic salary" | S23 | Owner's choice (the plan's pay lines): basic + fixed allowances on the pay record, deductions typed in each run; no tax or pension. Allowances column and field added; banner reworded | Update A19.4, A19.6, A19.7, A19.10 for allowances and deductions |
| 183 | A19.4–A19.7 Accountant sidebar has "Payslips" | S23 | No separate Payslips list: payslips open from each run's rows | Remove, or design the list |
| 184 | A19.6 Bank schedule; A19.9 Export | S23 | Bank schedule is a printable A4 list with full account numbers (owner's choice; no bank upload file). Export is a CSV with masked accounts. Per-line Pay menu (Mark paid, deductions, Hold) has no frame | Frame for the bank schedule and the line menu |
| 185 | Staff ID cards: no frame | S23 | Owner's choice: the three A05.6 designs with STAFF wording, the position and Staff ID; `/staff/id-cards` (like A05.6) and `/print/staff-cards`. The gate names a staff card but records no attendance | Staff card frames |
| 186 | P02 Licence row actions (Send invoice, Record payment, Open) | S24 | One licence page per school (`/console/licences/[schoolId]`) holding the licence facts, Send invoice (amount typed by the owner) and Record payment (paid date), plus its invoices; the list has Open | Frame for the licence page and the payment dialog |
| 187 | Licence invoice: no frame | S24 | Owner's choice: emailed text plus a printable A4 copy (`/console/invoice/[id]`): school, period, amount, bank details, reference `LIC-YYYY-NNNN`. Bank details are typed on Hosting and alerts | Invoice frame |
| 188 | P03 scopes ("Read-only: Report cards" and others) and the "view as" screens | S24 | Owner's choice: three scopes (pupils list, attendance today, fees list), each one read-only table in the console; 1–48 hours | Agree the scope list; frames for the read-only views |
| 189 | School side of support access ("An Administrator must grant it"): no frame | S24 | `/access/support` in Users and access: requests with Grant / Decline / End now, and "What support viewed" | Frame in the A04 Access set |
| 190 | P04 Backups, Releases and Hosting and alerts pages: no frames (only the cards and the Releases table on P04) | S24 | Tabs under Operations: backup log (from the Backup workflow), release log with four steps (backup, outside school hours, rollback ready, schools told), hosting bills and card, alert recipients and switches, alerts sent | Frames for the three tabs |
| 191 | P05 "Owner security" (side menu item): no frame | S25 | `/console/audit/security`: console accounts with two-step state, recovery codes left, signed-in devices, last sign-in; the last 30 days of sign-ins and account changes. View only (lost phone: `--reset-two-step`) | Frame for Owner security |
| 192 | P06 "New export" and "About 10 min" | S25 | New export is a form beside the table (school, scope); the tick makes one export a run (every 5 minutes), so the row says "A few minutes". Scopes as in Figma (Full, Pupils and guardians, Results) | Frame for the New export form |
| 193 | P06 erasure step 1 "Written request": no upload frame | S25 | Owner's choice: the Owner uploads the Director's signed letter (PDF, JPG or PNG, up to 2 MB) with who signed and the date, in a form beside the list | Frame for recording the request |
| 194 | Erasure "Erase and certify" confirmation and the certificate: no frames | S25 | Typing the school's name confirms; the certificate is a printable A4 page (school, request, final export, hold, erased by, rows deleted, when older backups expire) | Frames for the confirmation and the certificate |
| 195 | S26 "Find your school" at the shared address: no frame | S26 | `/find-school` in the sign-in pages' layout: a name search listing matching schools with their addresses, and "Sign in here" for people who don't know it | Frame for Find your school |
| 196 | S26 Change web address (console school detail): no frame | S26 | A card under the licence on P01.6 Overview: new address, a note that the old one forwards for 90 days and the Administrators are emailed | Frame for changing a school's address |
