 Built: same A4 page, scrolls | Built: same page, stacked | Built: same page, stacked | Built: /fees/items | Built: /print/receipts/[id] | Built: /fees/invoices/[id] | Built: /fees (tabs, tiles, Confirm panel) | Not built (BACKLOG) | Built: `/attendance/corrections/new` at phone width | Built: `/attendance/corrections` at phone width | Not built (see A06.9) | Built: `/attendance/absentees` at phone width | Built: `/attendance/register` at phone width | Not built (BACKLOG) | Not built (BACKLOG, owner's choice) | Built: `/attendance/corrections/new` | Built: `/attendance/corrections` | Not built: a class teacher sees absentees on the register | Built: `/attendance/absentees` (no notice columns: S10) | Built: `/attendance/register` | Not built (BACKLOG, owner's choice) | Built: `/attendance` at phone width | Built: `/attendance` (no Send absence notices / device card) | Built: "No connection" message; nothing is queued offline (BACKLOG) | Built: Late count on `/gate`, Late chip on the register | Built: `/gate` done screen; first the family list with ticks (DESIGN-GAPS #59) | Built: `/gate` (camera + School ID) |# Design map

Every page and frame of the Figma file "Edupilot | Product Design System"
(key `Kdf1Qr842Z4olLfFuE6pT0`, v2 board), mapped to what it becomes in code and the sprint
that builds it (sprints from `Edupilot-Sprint-Plan.md`). Rows marked **(confirm with owner)**
are my best guess. The three "Archive v1" pages (0:1, 3:234, 3:542) are excluded.

Each sprint updates this file with the node ids it actually used.

## Foundations and components (S0)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| Foundations | 2021:2 | `src/styles/tokens.css`, `src/styles/typography.css` | S0 | Colours, type, spacing, radius, shadow, motion |
| Components (board) | 2022:2 | `/dev/components` preview | S0 | |
| Icons | 2022:8 | `src/components/Icon` (26 icons) | S0 | |
| Button | 2022:212 | `src/components/Button` | S0 | |
| Status Chip | 2022:233 | `src/components/StatusChip` | S0 | |
| Text Field | 2024:24 | `src/components/Input` (also styles `Select`) | S0 | |
| Stat Card | 2024:28 | `src/components/StatCard` | S0 | |
| Avatar | 2024:33 | `src/components/Avatar` | S0 | |
| Nav Item | 2024:45 | `src/components/NavItem` (`NavItem`) | S0 | |
| Nav Sub Item | 2115:99 | `src/components/NavItem` (`NavSubItem`) | S0 | |
| Alert Banner | 2024:78 | `src/components/AlertBanner` | S0 | |
| Approval Stamp | 2024:82 | `src/components/ApprovalStamp` | S0 | |
| Audit Footer | 2024:87 | `src/components/AuditFooter` | S0 | |
| Offline Indicator | 2024:101 | `src/components/OfflineIndicator` | S0 | |
| Sidebar (inside A01 2025:2) | 2025:3 | `src/components/AppShell/Sidebar` | S0 | |
| Top bar (inside A01 2025:2) | 2025:95 | `src/components/AppShell/TopBar` | S0 | |
| Mobile header (inside A02.m3) | 2049:253 | `AppShell` mobile header | S0 | |
| Bottom nav (inside A02.m3) | 2049:262 | `src/components/AppShell/BottomNav` | S0 | |
| Table (inside A02.4) | 2046:413 | `src/components/Table` | S0 | |
| Confirm payment drawer (inside A08) | 2030:242 | `src/components/Modal` styling; full Drawer later | S0 / S9 | S9: ConfirmPanel on /fees (no drawer) |
| Pagination (inside A05) | 2042:332 | Pagination component | S3 | Built as Previous / Next in the pupil list (gap #43) |
| Tab "To confirm (5)" (inside A08) | 2030:126 | `src/components/Tabs` | S1 | Not on Components page; built for A04 |
| Checkboxes | 2110:913 | `src/components/Checkbox` | S1 | Not on Components page; built for the matrix and group pickers |

## Screens by page

### 00 — Cover & Index (page 2017:273)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| Cover / Edupilot v2 | 2034:2 | — | — | Index page, nothing to build |

### 03 — A01 Home (page 2017:274)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A01 Home / Director · Desktop 1440 | 2025:2 | Screen, desktop layout | S13 | Built: `/` (gaps #112–114) |
| A01 Home / Director · Mobile 375 | 2025:205 | Screen, mobile layout | S13 | Built: `/` at phone width (gap #120) |
| A01 Home / Class Teacher · Desktop 1440 | 2100:311 | Screen, desktop layout | S13 | Built: `/` (gap #117) |
| A01 Home / Subject Teacher · Desktop 1440 | 2100:991 | Screen, desktop layout | S13 | Built: `/` (gap #122) |
| A01 Home / Administrator · Desktop 1440 | 2117:543 | Screen, desktop layout | S13 | Built: `/` (gaps #115, #121) |
| A01 Home / Officer · Desktop 1440 | 2117:1172 | Screen, desktop layout | S13 | Built: `/` for Administration (gap #116) |
| A01 Home / Accountant · Desktop 1440 | 2117:1988 | Screen, desktop layout | S13 | Built: `/` (gaps #118, #119) |
| A01 Home / Class Teacher · Mobile 375 | 2118:703 | Screen, mobile layout | S13 | Built: `/` at phone width (gap #120) |
| A01 Home / Subject Teacher · Mobile 375 | 2118:933 | Screen, mobile layout | S13 | Built: `/` at phone width (gap #120) |
| A01 Home / Administrator · Mobile 375 | 2118:1137 | Screen, mobile layout | S13 | Built: `/` at phone width (gap #120) |
| A01 Home / Officer · Mobile 375 | 2118:1284 | Screen, mobile layout | S13 | Built: `/` at phone width (gap #120) |
| A01 Home / Accountant · Mobile 375 | 2118:1464 | Screen, mobile layout | S13 | Built: `/` at phone width (gap #120) |
| A01 Home / Gate · Mobile 375 (opens on the scan screen) | 2118:1621 | Screen, mobile layout | S6 (confirm with owner) | Gate role home opens on the scan screen |

### 04 — A02 Sign-in & Sessions (page 2017:275)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A02 / 1 Request sign-in link · Desktop | 2027:2 | Screen, desktop layout | S1 | Layout used by `/sign-in` (password sign-in, DESIGN-GAPS #155) |
| A02 / 2 Enter code · Desktop | 2027:50 | Screen, desktop layout | S1 | Removed with passwords (no codes) |
| A02 / 3 Signed in · Desktop | 2027:100 | Screen, desktop layout | S1 | Built: `/welcome` |
| A02 / 1 Request sign-in link · Mobile 375 | 2027:141 | Screen, mobile layout | S1 | Built: `/sign-in` below 900 px |
| A02.4 Gate device setup | 2046:121 | Screen, desktop layout | S6 (confirm with owner) | Gate phones are registered with the gate QR work |
| A02.5 Session management | 2046:308 | Screen, desktop layout | S1 | Built: `/account/sessions` |
| A02.m3 Gate devices | 2049:252 | Screen, mobile layout | S6 (confirm with owner) | Gate phones are registered with the gate QR work |
| A02.m4 Sessions | 2049:323 | Screen, mobile layout | S1 | Partly: `/account/sessions` uses the desktop table (scrolls sideways); phone frame not yet matched |

### 05 — A03 School Setup (page 2037:74)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A03.1 School profile | 2039:74 | Screen, desktop layout | S2 | Built: `/setup/profile` (plus Bank account card, gap #26) |
| A03.2 Terms and sessions | 2039:266 | Screen, desktop layout | S2 | Built: `/setup/terms` (no pupil counts until S3) |
| A03.3 Classes and subjects | 2039:481 | Screen, desktop layout | S2 | Built: `/setup/classes` (no Pupils / Class teacher columns until S3) |
| A03.4 Teacher assignments | 2039:748 | Screen, desktop layout | S3 | Built: `/setup/assignments` (form: gap #42) |
| A03.m1 School profile | 2049:712 | Screen, mobile layout | S2 | Built: same page, logo card first on phones |
| A03.m2 Terms | 2049:797 | Screen, mobile layout | S2 | Built: term cards on phones |
| A03.m3 Classes | 2049:883 | Screen, mobile layout | S2 | Built: class cards on phones |
| A03.m4 Teachers | 2049:962 | Screen, mobile layout | S3 | Built with A03.4 (table scrolls sideways) |

### 06 — A04 Users, Permissions and Audit (page 2037:75)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A04.1 Users | 2040:74 | Screen, desktop layout | S1 | Built: `/access/users` |
| A04.2 Permissions matrix | 2040:372 | Screen, desktop layout | S1 | Built: `/access/permissions` |
| A04.3 Audit log | 2040:683 | Screen, desktop layout | S1 | Built: `/access/audit` |
| A04.m1 Users | 2049:1331 | Screen, mobile layout | S1 | Built: `/access/users` cards below 768 px |
| A04.m2 Permissions | 2049:1437 | Screen, mobile layout | S1 | Built: `/access/permissions` one group at a time |
| A04.m3 Audit log | 2049:1553 | Screen, mobile layout | S1 | Partly: `/access/audit` uses the desktop table (scrolls sideways); phone frame not yet matched |

### 07 — A05 Pupils and Families (page 2037:76)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A05.1 Pupil directory | 2042:74 | Screen, desktop layout | S3 | Built: `/pupils` (Enrollments: BACKLOG) |
| A05.2 Pupil profile | 2042:339 | Screen, desktop layout | S3 | Built: `/pupils/[id]` (tabs: gap #38) |
| A05.3 Import pupils | 2042:524 | Screen, desktop layout | S3 | Built: `/pupils/import`, CSV only (gap #36) |
| A05.m1 Pupil directory | 2049:1870 | Screen, mobile layout | S3 | Built: cards on phones |
| A05.m2 Pupil profile | 2049:1987 | Screen, mobile layout | S3 | Built: cards stack on phones |
| A05.m3 Import pupils | 2049:2067 | Screen, mobile layout | S3 | Built |
| A05.4 Add pupil with photo | 2136:476 | Screen, desktop layout | S3 | Built: `/pupils/new` |
| A05.5 Edit pupil with photo | 2136:721 | Screen, desktop layout | S3 | Built: `/pupils/[id]/edit` |
| A05.m4 Add pupil with photo | 2136:971 | Screen, mobile layout | S3 | Built |
| A05.m5 Edit pupil with photo | 2136:1103 | Screen, mobile layout | S3 | Built |
| A05.6 ID option A front: Classic | 2137:770 | Screen, desktop layout | S21 | Built: `IdCard` (features/id-cards/ui), scaled to 54 × 85.6 mm |
| A05.6 ID option A back: Classic | 2137:793 | Screen, desktop layout | S21 | Built: `IdCard` (features/id-cards/ui), scaled to 54 × 85.6 mm |
| A05.6 ID option B front: Bold | 2137:804 | Screen, desktop layout | S21 | Built: `IdCard` (features/id-cards/ui), scaled to 54 × 85.6 mm |
| A05.6 ID option B back: Bold | 2137:827 | Screen, desktop layout | S21 | Built: `IdCard` (features/id-cards/ui), scaled to 54 × 85.6 mm |
| A05.6 ID option C front: Landscape | 2137:836 | Screen, desktop layout | S21 | Built: `IdCard` (features/id-cards/ui), scaled to 54 × 85.6 mm |
| A05.6 ID option C back: Landscape | 2137:862 | Screen, desktop layout | S21 | Built: `IdCard` (features/id-cards/ui), scaled to 54 × 85.6 mm |
| A05.6 Pupil ID cards | 2137:1017 | Screen, desktop layout | S21 | Built: `/pupils/id-cards`, print sheet `/print/id-cards` |
| A05.m6 Pupil ID cards | 2137:1508 | Screen, mobile layout | S21 | Built: designs stack, table scrolls sideways |

### 08 — A06 Attendance and Gate (page 2017:276)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A06 Gate / 1 Ready · Mobile 375 | 2029:2 | Screen, mobile layout | S6 |  |
| A06 Gate / 2 Arrived · Mobile 375 | 2029:33 | Screen, mobile layout | S6 |  |
| A06 Gate / 3 Late · Mobile 375 | 2029:61 | Screen, mobile layout | S6 |  |
| A06 Gate / 4 Offline · Mobile 375 | 2029:90 | Screen, mobile layout | S6 |  |
| A06.5 Attendance monitor | 2043:105 | Screen, desktop layout | S6 |  |
| A06.m5 Attendance monitor | 2049:2249 | Screen, mobile layout | S6 |  |
| A06.6 Gate devices | 2107:343 | Screen, desktop layout | S6 |  |
| A06.7 Class register (Class Teacher) | 2107:817 | Screen, desktop layout | S6 |  |
| A06.8 Absentees dashboard | 2107:1389 | Screen, desktop layout | S6 / S10 | S10: Caring message column, Send absence notices |  |
| A06.9 Class absentees (Class Teacher) | 2107:2112 | Screen, desktop layout | S6 |  |
| A06.10 Attendance corrections | 2107:2681 | Screen, desktop layout | S6 |  |
| A06.11 New correction | 2107:3148 | Screen, desktop layout | S6 |  |
| A06.12 Approved absence | 2107:3423 | Screen, desktop layout | S6 |  |
| A06.m6 Gate devices | 2108:697 | Screen, mobile layout | S6 |  |
| A06.m7 Class register (Class Teacher) | 2108:812 | Screen, mobile layout | S6 |  |
| A06.m8 Absentees dashboard | 2108:1062 | Screen, mobile layout | S6 |  |
| A06.m9 Class absentees (Class Teacher) | 2108:1195 | Screen, mobile layout | S6 |  |
| A06.m10 Attendance corrections | 2108:1393 | Screen, mobile layout | S6 |  |
| A06.m11 New correction | 2108:1501 | Screen, mobile layout | S6 |  |
| A06.m12 Approved absence | 2108:1594 | Screen, mobile layout | S6 |  |

### 09 — A07 Results and Report Cards (page 2037:77)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A07.1 Score entry | 2044:74 | Screen, desktop layout | S7 | Built: `/results/entry` (subject comment column, #63) |
| A07.2 Results approval | 2044:325 | Screen, desktop layout | S7 | Built: `/results/approval` |
| A07.3 Report card A4 | 2044:560 | Screen, desktop layout | S8 | Built: Classic layout, `/print/report-cards` |
| A07.m1 Score entry | 2050:243 | Screen, mobile layout | S7 | Built: `/results/entry` at phone width |
| A07.m2 Results approval | 2050:404 | Screen, mobile layout | S7 | Built: `/results/approval` at phone width |
| A07.m3 Report card | 2050:492 | Screen, mobile layout | S8 | Not built: the A4 card scrolls on a phone (BACKLOG, S11) |
| A07.4 Report schemes | 2120:537 | Screen, desktop layout | S7 or S8 (confirm with owner) | Built: `/results/schemes` (one per level, #66) |
| A07.5 Scheme editor: components and max marks | 2120:1027 | Screen, desktop layout | S7 or S8 (confirm with owner) | Built: `/results/schemes/[level]` (no Display and layout tab, #64) |
| A07.6 Scheme editor: grade bands | 2120:1490 | Screen, desktop layout | S7 | S2 reuses its table for the school default bands (`/setup/grading`); Built: `/results/schemes/[level]` |
| A07.7 Term scheme copies | 2120:1957 | Screen, desktop layout | S7 or S8 (confirm with owner) | Not built: copies are kept automatically (BACKLOG) |
| A07.8 Score entry: choose class and subject | 2120:2384 | Screen, desktop layout | S7 | Built: `/results` |
| A07.9 Comments: subject comments | 2120:2822 | Screen, desktop layout | S7 | Built as a column on `/results/entry` (#63) |
| A07.10 Comments: traits and homework | 2121:952 | Screen, desktop layout | S7 | Not built (BACKLOG, owner's choice) |
| A07.11 Comments: class comment and comment bank | 2121:1418 | Screen, desktop layout | S7 | Built: `/results/class-comment` (no comment bank: BACKLOG) |
| A07.12 Approval: reopen and history | 2121:1975 | Screen, desktop layout | S7 | Built: `/results/approval/[armId]` |
| A07.13 Report generation | 2121:2458 | Screen, desktop layout | S7 or S8 (confirm with owner) | Built: `/results/reports` (layout per level, #70) |
| A07.14 Generation queue and bulk print | 2121:2929 | Screen, desktop layout | S8 | Not built: Print class prints every card (#71) |
| A07.15 Result links | 2121:3450 | Screen, desktop layout | S11 | Built: `/results/links` |
| A07.16 Create result links | 2121:3971 | Screen, desktop layout | S11 | Built: `/results/links/new` (gap #101) |
| A07.17 Result link detail | 2121:4240 | Screen, desktop layout | S11 | Built: `/results/links/[id]` |
| A07.m4 Report schemes | 2121:4674 | Screen, mobile layout | S7 or S8 (confirm with owner) | Built: `/results/schemes` at phone width |
| A07.m5 Scheme editor | 2121:4798 | Screen, mobile layout | S7 or S8 (confirm with owner) | Built: `/results/schemes/[level]` at phone width |
| A07.m6 Grade bands | 2121:4930 | Screen, mobile layout | S7 | Built: `/results/schemes/[level]` at phone width |
| A07.m7 Term scheme copies | 2121:5051 | Screen, mobile layout | S7 or S8 (confirm with owner) | Not built (BACKLOG) |
| A07.m8 Score entry: choose class and subject | 2121:5141 | Screen, mobile layout | S7 | Built: `/results` at phone width |
| A07.m9 Subject comments | 2121:5321 | Screen, mobile layout | S7 | Built as a column on `/results/entry` |
| A07.m10 Traits and homework | 2121:5495 | Screen, mobile layout | S7 or S8 (confirm with owner) | Not built (BACKLOG) |
| A07.m11 Class comment | 2121:5673 | Screen, mobile layout | S7 | Built: `/results/class-comment` at phone width |
| A07.m12 Approval history | 2121:5845 | Screen, mobile layout | S7 | Built: `/results/approval/[armId]` at phone width |
| A07.m13 Report generation | 2121:5969 | Screen, mobile layout | S7 or S8 (confirm with owner) | Built: `/results/reports` at phone width |
| A07.m14 Generation queue | 2121:6082 | Screen, mobile layout | S7 or S8 (confirm with owner) | Not built (#71) |
| A07.m15 Result links | 2121:6181 | Screen, mobile layout | S7 |  |
| A07.m16 Create result links | 2121:6291 | Screen, mobile layout | S7 |  |
| A07.m17 Result link detail | 2121:6388 | Screen, mobile layout | S7 |  |
| A07.18 Early years report card A4 (rubric) | 2123:2034 | Screen, desktop layout | S8 | Built: Early years layout, `/print/report-cards` |
| A07.19 Rubric entry: early years | 2124:1938 | Screen, desktop layout | S7 |  |
| A07.20 Early years scheme: areas and rubric levels | 2124:2402 | Screen, desktop layout | S7 or S8 (confirm with owner) | S2 reuses its rubric levels table (`/setup/grading`) |
| A07.21 Head of School comment | 2124:3022 | Screen, desktop layout | S7 |  |
| A07.m18 Rubric entry: early years | 2124:3474 | Screen, mobile layout | S7 |  |
| A07.m19 Early years report card | 2124:3668 | Screen, mobile layout | S8 | Not built: the A4 card scrolls on a phone (BACKLOG, S11) |
| A07.m20 Head of School comment | 2124:3799 | Screen, mobile layout | S7 |  |
| A07.m21 Early years scheme | 2124:3917 | Screen, mobile layout | S7 or S8 (confirm with owner) |  |
| A07.22 Signature: class teacher | 2129:2175 | Screen, desktop layout | S22 | Built: `/account/signature` |
| A07.23 Signature: Head of School | 2129:2439 | Screen, desktop layout | S22 | Built: `/account/signature` (Director) |
| A07.m22 Signature: class teacher | 2129:2763 | Screen, mobile layout | S22 | Built: same page at phone width |
| A07.m23 Signature: Head of School | 2129:2927 | Screen, mobile layout | S22 | Built: same page at phone width |
| A07.3b Report card A4: with subject teacher comments | 2140:2365 | Screen, desktop layout | S8 | Built: With subject teacher comments layout |
| A07.3c Report card A4 landscape (page 1) | 2142:2380 | Screen, desktop layout | S8 | Built: Landscape layout page 1 |
| A07.3c Report card A4 landscape (page 2) | 2142:2634 | Screen, desktop layout | S8 | Built: Landscape layout page 2 (no traits or homework, #72) |

### 10 — A08 Fees and Payments (page 2017:277)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A08 Fees / Accountant · Payments to confirm · Desktop 1440 | 2030:2 | Screen, desktop layout | S9 | Built: /fees (tabs, tiles, Confirm panel) |
| A08.2 Invoice detail | 2045:173 | Screen, desktop layout | S9 | Built: /fees/invoices/[id] |
| A08.3 Receipt A4 | 2045:359 | Screen, desktop layout | S9 | Built: /print/receipts/[id] |
| A08.4 Fee items | 2045:452 | Screen, desktop layout | S9 | Built: /fees/items |
| A08.m2 Invoice detail | 2050:803 | Screen, mobile layout | S9 | Built: same page, stacked |
| A08.m3 Fee items | 2050:890 | Screen, mobile layout | S9 | Built: same page, stacked |
| A08.m4 Receipt | 2050:962 | Screen, mobile layout | S9 | Built: same A4 page, scrolls |

### 11 — A09 Parent Portal (page 2017:278)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A09 Parent / 1 Home · Amina · Mobile 375 | 2031:2 | Screen, mobile layout | S11 | Built: `/parent` |
| A09 Parent / 2 Home · Tobi · Mobile 375 | 2031:92 | Screen, mobile layout | S11 | Built: `/parent?child=` |
| A09.m3 Child results | 2050:1088 | Screen, mobile layout | S11 | Built: `/parent/results` |
| A09.m4 Child fees | 2050:1183 | Screen, mobile layout | S11 | Built: `/parent/fees` |
| A09.m5 Child attendance | 2050:1272 | Screen, mobile layout | S11 | Built: `/parent/attendance` |
| A09.d1 Parent home | 2052:232 | Screen, desktop layout | S11 | Partly: the phone layout widens (BACKLOG) |
| A09.d2 Child results | 2052:388 | Screen, desktop layout | S11 | Partly: the phone layout widens (BACKLOG) |
| A09.d3 Child fees | 2052:620 | Screen, desktop layout | S11 | Partly: the phone layout widens (BACKLOG) |

### 12 — A10 Promotion (page 2051:74)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A10.d1 Promotion run | 2054:74 | Screen, desktop layout | S14 | Built: `/promotion` (no Save progress, DESIGN-GAPS #146) |
| A10.d2 Class review | 2054:300 | Screen, desktop layout | S14 | Built: `/promotion/review/[armId]` (select instead of drag, #148) |
| A10.m1 Promotion run | 2054:507 | Screen, mobile layout | S14 | Partly: stat cards stack; table scrolls (#149) |
| A10.m2 Class review | 2054:593 | Screen, mobile layout | S14 | Partly: table scrolls instead of cards (#149) |

### 13 — A11 Admissions (page 2051:75)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A11.d1 Admissions pipeline | 2055:74 | Screen, desktop layout | S4 | Built: `/admissions` (four statuses, DESIGN-GAPS #46) |
| A11.d2 Application detail | 2055:209 | Screen, desktop layout | S4 | Built: `/admissions/[id]` (no Documents card) |
| A11.m1 Admissions list | 2055:385 | Screen, mobile layout | S4 | Built: `/admissions` at phone width |
| A11.m2 Application detail | 2055:493 | Screen, mobile layout | S4 | Built: `/admissions/[id]` at phone width |

### 14 — A12 Transport (page 2051:76)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A12.d1 Routes | 2056:74 | Screen, desktop layout | S12 | Built: `/transport` (Seats free tile, gap #106) |
| A12.d2 Route detail | 2056:281 | Screen, desktop layout | S12 | Built: `/transport/routes/[id]` (↑ / ↓, gaps #105, #107) |
| A12.m1 Routes | 2056:495 | Screen, mobile layout | S12 | Built: `/transport` at phone width |
| A12.m2 Route detail | 2056:577 | Screen, mobile layout | S12 | Built: `/transport/routes/[id]` at phone width |
| A12.m3 Vehicles | 2096:1044 | Screen, mobile layout | S12 | Built: `/transport/vehicles` at phone width |
| A12.m4 Drivers and assistants | 2096:1158 | Screen, mobile layout | S12 | Built: `/transport/crew` at phone width |
| A12.d3 Vehicles | 2097:453 | Screen, desktop layout | S12 | Built: `/transport/vehicles` (form, gap #104) |
| A12.d4 Drivers and assistants | 2097:819 | Screen, desktop layout | S12 | Built: `/transport/crew` (gap #108) |
| A12.d5 Zones and zone fees | 2097:1253 | Screen, desktop layout | S12 | Built: `/transport/zones` (fees for fee setters only, gap #110) |
| A12.d6 Pupil assignment | 2097:1574 | Screen, desktop layout | S12 | Built: `/transport/assignments` (gap #109) |
| A12.m5 Zones and zone fees | 2097:2002 | Screen, mobile layout | S12 | Built: `/transport/zones` at phone width |
| A12.m6 Pupil assignment | 2097:2105 | Screen, mobile layout | S12 | Built: `/transport/assignments` at phone width |
| A12.d7 Mid-term join or leave | 2099:859 | Screen, desktop layout | S12 | Built: `/transport/mid-term` |
| A12.m7 Mid-term join or leave | 2099:1196 | Screen, mobile layout | S12 | Built: `/transport/mid-term` at phone width |

### 15 — A13 Calendar (page 2051:77)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A13.d1 Month view | 2057:74 | Screen, desktop layout | S5 | Built: `/calendar` |
| A13.d2 Add event | 2057:307 | Screen, desktop layout | S5 | Built: `/calendar/new`, `/calendar/[id]` (no Repeats / notice) |
| A13.m1 Agenda | 2057:462 | Screen, mobile layout | S5 | Built: `/calendar` at phone width, `/calendar/events` |
| A13.m2 Add event | 2057:546 | Screen, mobile layout | S5 | Built: `/calendar/new` at phone width |

### 16 — A14 Notifications and Messaging (page 2051:78)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A14.d1 Messages | 2058:74 | Screen, desktop layout | Later | Not built (owner's choice, S10): two-way messages in BACKLOG |
| A14.d2 Broadcast | 2058:231 | Screen, desktop layout | S10 | Built: `/notices/new`; sent list `/notices` |
| A14.m1 Notifications | 2058:370 | Screen, mobile layout | Later | Not built: needs two-way messages (BACKLOG) |
| A14.m2 Broadcast | 2058:456 | Screen, mobile layout | S10 | Built: `/notices/new` at phone width (stacked) |

### 17 — A15 Reports and Dashboards (page 2051:79)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A15.d1 Director dashboard | 2059:74 | Screen, desktop layout | Later | Not built: owner's choice in S13 (BACKLOG) |
| A15.d2 Report library | 2059:247 | Screen, desktop layout | Later | Not built: owner's choice in S13 (BACKLOG) |
| A15.m1 Dashboard | 2059:427 | Screen, mobile layout | Later | Not built: owner's choice in S13 (BACKLOG) |
| A15.m2 Reports | 2059:538 | Screen, mobile layout | Later | Not built: owner's choice in S13 (BACKLOG) |

### 18 — A16 Announcements (page 2061:74)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A16.1 Announcements list | 2064:74 | Screen, desktop layout | Later | Not built in S10 (owner's choice: Broadcast only); DESIGN-GAPS #94 |
| A16.2 New announcement | 2064:343 | Screen, desktop layout | Later | Not built in S10 (owner's choice: Broadcast only); DESIGN-GAPS #94 |
| A16.m1 Announcements | 2064:521 | Screen, mobile layout | Later | Not built in S10 (owner's choice: Broadcast only); DESIGN-GAPS #94 |
| A16.m2 Announcement detail | 2064:604 | Screen, mobile layout | Later | Not built in S10 (owner's choice: Broadcast only); DESIGN-GAPS #94 |

### 19 — A17 Practice Link (page 2061:75)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A17.1 Practice Link overview | 2067:74 | Screen, desktop layout | Later | Not built: the practice team issues codes; the parent opens Practice from the child card (gaps #132, #137) |
| A17.2 Issue codes | 2067:313 | Screen, desktop layout | Later | Not built: the practice team issues codes; the parent opens Practice from the child card (gaps #132, #137) |
| A17.m1 Practice Link | 2067:493 | Screen, mobile layout | Later | Not built: the practice team issues codes; the parent opens Practice from the child card (gaps #132, #137) |
| A17.m2 Issue codes | 2067:572 | Screen, mobile layout | Later | Not built: the practice team issues codes; the parent opens Practice from the child card (gaps #132, #137) |
| A17.3 Open Practice | 2103:410 | Screen, desktop layout | Later | Not built: the practice team issues codes; the parent opens Practice from the child card (gaps #132, #137) |
| A17.4 Practice results | 2103:822 | Screen, desktop layout | S16 | Built: `/results/practice` (gaps #138, #139) |
| A17.m3 Open Practice | 2103:1249 | Screen, mobile layout | Later | Not built: the practice team issues codes; the parent opens Practice from the child card (gaps #132, #137) |
| A17.m4 Practice results | 2103:1369 | Screen, mobile layout | S16 | Built: `/results/practice` at phone width |

### 20 — A18 Data Centre (page 2061:76)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A18.1 Data Centre overview | 2069:74 | Screen, desktop layout | S17 | Not built: DESIGN-GAPS #151–#153 |
| A18.2 Import pupils: check rows | 2069:355 | Screen, desktop layout | S3 | Pupils import check rows (/pupils/import) |
| A18.m1 Data Centre | 2069:598 | Screen, mobile layout | S17 | Not built: DESIGN-GAPS #151–#153 |
| A18.m2 Import check rows | 2069:683 | Screen, mobile layout | S3 | Pupils import, phone layout |
| A18.3 Import: upload file | 2102:544 | Screen, desktop layout | S17 | Built: /data/import step 1 (past results) |
| A18.4 Import: match columns | 2102:956 | Screen, desktop layout | S17 | Not built: DESIGN-GAPS #151–#153 |
| A18.5 Import: preview and commit | 2102:1398 | Screen, desktop layout | S17 | Built: /data/import steps 2–3 |
| A18.6 Import history | 2102:1797 | Screen, desktop layout | S17 | Built: /data/imports |
| A18.8 Export school data | 2102:2225 | Screen, desktop layout | S17 | Not built: DESIGN-GAPS #151–#153 |
| A18.m3 Import: upload file | 2103:2069 | Screen, mobile layout | S17 | Built: same page, phone layout |
| A18.m4 Import: match columns | 2103:2201 | Screen, mobile layout | S17 | Not built: DESIGN-GAPS #151–#153 |
| A18.m5 Import: preview and commit | 2103:2344 | Screen, mobile layout | S17 | Built: same page, phone layout |
| A18.m6 Import history | 2103:2468 | Screen, mobile layout | S17 | Built: same page, phone layout |
| A18.m8 Export school data | 2103:2592 | Screen, mobile layout | S17 | Not built: DESIGN-GAPS #151–#153 |
| A18.7 Import fees (Accountant) | 2103:2893 | Screen, desktop layout | S17 | Not built: DESIGN-GAPS #151–#153 |
| A18.m7 Import fees (Accountant) | 2103:3447 | Screen, mobile layout | S17 | Not built: DESIGN-GAPS #151–#153 |

### 21 — P Platform Console (page 2017:279)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| P01 Console / Schools and onboarding · Desktop 1440 | 2032:2 | Screen, desktop layout | Console slice 1 | Built: `/console/schools` (gaps #162, #163) |
| P01.2 Add school: licence · Desktop 1440 | 2071:131 | Screen, desktop layout | S19 | Built: step 2 of `/console/schools/new` (gap #172) |
| P02 Licences and renewals · Desktop 1440 | 2071:294 | Screen, desktop layout | Console S24 | Built: `/console/licences`, `/console/licences/[schoolId]`, `/console/licences/invoices`, `/console/invoice/[id]` (gaps #186, #187) |
| P03 Support access · Desktop 1440 | 2071:510 | Screen, desktop layout | Console S24 | Built: `/console/support`, `/console/support/[grantId]`; school side `/access/support` (gaps #188, #189) |
| P01.m1 Schools · Mobile 375 | 2071:686 | Screen, mobile layout | Console slice 1 | Built: `/console/schools` at phone width |
| P01.m2 School detail · Mobile 375 | 2071:756 | Screen, mobile layout | S19 | Built: `/console/schools/[id]` at phone width |
| P02.m Licences · Mobile 375 | 2071:824 | Screen, mobile layout | Console S24 | Built: `/console/licences` at phone width (table scrolls) |
| P03.m Support access · Mobile 375 | 2071:889 | Screen, mobile layout | Console S24 | Built: `/console/support` at phone width |
| P04 Operations and releases · Desktop 1440 | 2072:460 | Screen, desktop layout | Console slice 1 | Built: `/console/operations` + tabs `/backups`, `/releases`, `/hosting` (S24; gaps #166, #190) |
| P05 Platform audit · Desktop 1440 | 2072:669 | Screen, desktop layout | Console S25 | Built: `/console/audit`, `/console/audit/security` (gap #191) |
| P06 Data export and erasure · Desktop 1440 | 2072:867 | Screen, desktop layout | Console S25 | Built: `/console/data` (exports), `/console/data/erasure` (gaps #192, #193) |
| P04.m Operations · Mobile 375 | 2072:1054 | Screen, mobile layout | Console slice 1 | Built: `/console/operations` at phone width |
| P05.m Platform audit · Mobile 375 | 2072:1128 | Screen, mobile layout | Console S25 | Built: `/console/audit` at phone width |
| P06.m Erasure request · Mobile 375 | 2072:1194 | Screen, mobile layout | Console S25 | Built: `/console/data/erasure/[id]` (steps, Cancel request, Erase), certificate `/console/certificate/[id]` (gap #194) |
| P01.1 Add school: school | 2174:1569 | Screen, desktop layout | S19 | Built: step 1 of `/console/schools/new` |
| P01.3 Add school: administrator | 2174:1769 | Screen, desktop layout | S19 | Built: step 3 (gap #170) |
| P01.4 Add school: import data | 2174:1955 | Screen, desktop layout | S19 | Built: step 4, check now, import later (gap #171) |
| P01.5 Add school: review | 2174:2133 | Screen, desktop layout | S19 | Built: Review and create |
| P01.6 School detail | 2175:1810 | Screen, desktop layout | S19 | Built: `/console/schools/[id]` with tabs (gap #173) |
| P01.7 Change status | 2175:2033 | Screen, desktop layout | S19 | Built: `/console/schools/[id]/status` |
| P01.8 Feature switches | 2175:2214 | Screen, desktop layout | S19 | Built: `/console/schools/[id]/features` |
| P01.9 Import schools | 2175:2426 | Screen, desktop layout | S19 | Built: `/console/schools/import` (gap #174) |
| Console Sidebar / Accordion | 2173:1367 | Component | S20 | Built (S20): navy sidebar, one group open at a time, current group opens on load |

### 22 — Q Practice (page 2017:280)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| Q04 Mock exam / 1 Question 14 · Desktop 1440 | 2033:2 | Screen, desktop layout | S16 | Built: `/practice/exam/[id]` |
| Q04 Mock exam / 2 Option C selected · Desktop 1440 | 2033:160 | Screen, desktop layout | S16 | Built: `/practice/exam/[id]` (selected option) |
| Q01.1 Sign in · Desktop 1440 | 2078:108 | Screen, desktop layout | S15 | Built: `/practice/sign-in` (gap #123) |
| Q01.m1 Sign in · Mobile 375 | 2078:152 | Screen, mobile layout | S15 | Built: `/practice/sign-in` at phone width |
| Q01.m2 Create account · Mobile 375 | 2078:174 | Screen, mobile layout | S15 | Built: `/practice/sign-up` |
| Q02 Pupil home · Desktop 1440 | 2079:172 | Screen, desktop layout | S15 | Built: `/practice` (mock cards S16, gap #124) |
| Q02.m Pupil home · Mobile 375 | 2079:280 | Screen, mobile layout | S15 | Built: `/practice` at phone width |
| Q03 Practice mode · Desktop 1440 | 2079:345 | Screen, desktop layout | S15 | Built: `/practice/learn` (gap #125) |
| Q03.m Practice mode · Mobile 375 | 2079:441 | Screen, mobile layout | S15 | Built: `/practice/learn` at phone width |
| Q04.m Mock exam question 14 · Mobile 375 | 2081:239 | Screen, mobile layout | S16 | Built: `/practice/exam/[id]` at phone width (gap #141) |
| Q05 Results and review · Desktop 1440 | 2081:279 | Screen, desktop layout | S16 | Built: `/practice/results/[id]` (gaps #136, #142) |
| Q05.m Results · Mobile 375 | 2081:454 | Screen, mobile layout | S16 | Built: `/practice/results/[id]` at phone width |
| Q06 Code redemption · Desktop 1440 | 2081:526 | Screen, desktop layout | S16 | Built: `/practice/redeem` (gap #143) |
| Q06.m Code redemption error · Mobile 375 | 2081:579 | Screen, mobile layout | S16 | Built: `/practice/redeem` error at phone width |
| Q07 Question bank · Desktop 1440 | 2082:356 | Screen, desktop layout | S15 | Built: `/practice/team/questions` (gaps #126, #133) |
| Q07.m Question bank · Mobile 375 | 2082:585 | Screen, mobile layout | S15 | Built: `/practice/team/questions` at phone width |
| Q08 Exam formats · Desktop 1440 | 2082:654 | Screen, desktop layout | S15 | Built: `/practice/team/formats` (gap #128) |
| Q08.m Exam formats · Mobile 375 | 2082:829 | Screen, mobile layout | S15 | Built: `/practice/team/formats` at phone width |
| Q09 Question import · Desktop 1440 | 2082:902 | Screen, desktop layout | S15 | Built: `/practice/team/import` (gap #129) |
| Q09.m Question import · Mobile 375 | 2082:1107 | Screen, mobile layout | S15 | Built: `/practice/team/import` at phone width |
| Q10 Codes and batches · Desktop 1440 | 2084:680 | Screen, desktop layout | S16 | Built: `/practice/team/codes` |
| Q10.m Codes and batches · Mobile 375 | 2084:899 | Screen, mobile layout | S16 | Built: `/practice/team/codes` at phone width |
| Q11 Users and analytics · Desktop 1440 | 2084:972 | Screen, desktop layout | S16 | Not built (gap #140, BACKLOG) |
| Q11.m Users and analytics · Mobile 375 | 2084:1151 | Screen, mobile layout | S16 | Not built (gap #140, BACKLOG) |
| Q12 School link · Desktop 1440 | 2084:1232 | Screen, desktop layout | S15 | Built: `/practice/team/schools` (gap #130) |
| Q12.m School link · Mobile 375 | 2084:1406 | Screen, mobile layout | S15 | Built: `/practice/team/schools` at phone width |

### 23 — Flows and Prototype (page 2017:281)

No frames on this page.

### 24 — A19 Staff and Payroll (page 2138:74)

| Frame | Node id | Becomes | Sprint | Note |
|---|---|---|---|---|
| A19.1 Staff directory | 2138:274 | Screen, desktop layout | S3, S23 | Built: `/staff` (no Export); S23 adds Staff ID cards to the Staff menu |
| A19.2 Add staff | 2138:857 | Screen, desktop layout | S23 | Built: `/staff/new` with photo, start date, employment type, Sign-in role (invitation), Staff ID (gap #180) |
| A19.3 Staff profile | 2138:1183 | Screen, desktop layout | Later | Not built: `/staff/[id]` is the edit form (gap #181) |
| A19.4 Pay structure | 2139:634 | Screen, desktop layout | S23 | Built: `/payroll` (allowances column, gap #182) |
| A19.5 Payroll runs | 2139:1106 | Screen, desktop layout | S23 | Built: `/payroll/runs` |
| A19.6 Payroll run detail | 2139:1560 | Screen, desktop layout | S23 | Built: `/payroll/runs/[id]`; Bank schedule `/print/bank-schedule/[runId]` |
| A19.7 Payslip | 2139:2093 | Screen, desktop layout | S23 | Built: `/payroll/payslips/[lineId]`; PDF `/print/payslips/[lineId]`; Send to staff by email |
| A19.8 Payroll runs: Director view | 2139:2339 | Screen, desktop layout | S23 | Built: `/payroll/runs`, view only; Staff → Payroll runs |
| A19.9 Payroll run detail: Director view | 2139:2839 | Screen, desktop layout | S23 | Built: `/payroll/runs/[id]`, view only, Export CSV |
| A19.10 Edit pay record | 2139:3371 | Screen, desktop layout | S23 | Built: `/payroll/staff/[staffId]` (allowances field) |
| A19.m1 Staff directory | 2139:3653 | Screen, mobile layout | S3 | Built: `/staff` at phone width |
| A19.m2 Add staff | 2139:3781 | Screen, mobile layout | S23 | Built: same form at phone width |
| A19.m3 Payroll run | 2139:3906 | Screen, mobile layout | S23 | Built: same page at phone width |
| A19.m4 Payslip | 2139:4026 | Screen, mobile layout | S23 | Built: same page at phone width |
| A19.m5 Payroll runs: Director view | 2139:4124 | Screen, mobile layout | S23 | Built: same page at phone width |
