# S8 Report cards — summary

Goal from the plan: printable report cards in the chosen layouts.

## What you have now

- **Report cards** (Results → Report cards, `/results/reports`, Figma A07.13):
  - one row per class with results in the chosen term, showing pupils, scheme type, layout,
    Approved / Not approved, and **Ready** or **Preview only**;
  - a **term picker**, so cards of a closed term can still be printed;
  - **Print class** once a class is approved.
- **Class page** (`/results/reports/[arm]`): every pupil with days present, average and grade,
  and a link to their card.
- **The card itself** (`/print/report-cards?arm=&pupil=`) is shown at A4 size, outside the
  menu, with a **Print or save as PDF** button. One pupil prints one card. **Print class**
  prints the whole class, one card per page.
- **Four layouts, from Figma** (your choice):

  | Layout | Figma | Used for |
  |---|---|---|
  | Classic | A07.3 | One portrait page: CA, Exam, Total, Grade, Remark; total score, average, overall grade |
  | With subject teacher comments | A07.3b | Classic, with each subject teacher's comment instead of the remark |
  | Landscape (two pages) | A07.3c | Wakefield's Excel card, described below |
  | Early years | A07.18 | Always used for early years: a dot under the rubric level, plus a comment per area |

  The landscape card has two pages:
  - Page 1: subject groups (e.g. Literacy, Numeracy), each CA, CA total, exam, total, grade,
    highest mark in the class, class average, and one teacher's remark per group.
  - Page 2: the pupil-vs-class chart, the grade key, comments, signatures and next term.
- **Layout per level** (Results → Report schemes → a level → **Report card**). Choose the
  layout, then for each subject a **group** name and a **Grade only** tick.
  - Grade-only subjects show only their grade and are left out of the average (the "Other"
    rows of A07.3c).
  - The layout is read when a card is shown, so a change applies to past terms too. Marks and
    grade bands stay frozen per term (S7).
- **On every card**:
  - school name, address, email, motto and logo; the school colour comes from its theme;
  - the pupil photo, or initials if there is no photo;
  - class size, age and gender (landscape), and next term's first day;
  - attendance from S6, counting half days (e.g. "4.5 of 63"), from the first day of term to
    today, or to the last day once the term has ended.
- **Signatures** are typed names in italics: the class teacher, and the **Head of School name**
  (new field in School setup → School profile). There is an "Approved by <approver> · <date>"
  badge.
- **Preview before approval**: until the class is approved, every card shows a strip saying
  "Preview · these results are not approved yet…", and Print class is refused.
- **No positions or ranks** anywhere. Highest mark and class average are for comparison only.
- **Who**: the new permission **Print report cards** (Administrator, Director, Management,
  Administration). Approvers and "Edit any score" holders see every class. A class teacher
  previews and prints their own class.

## The numbers

These are in `src/features/reports/card-calc.ts`:

- **Subject total**: the sum of the marks (S7).
- **CA total**: every component except Exam. **Exam**: the component called Exam, or the last
  component if none is.
- **Pupil average**: the mean of the subject totals, without grade-only subjects. **Overall
  grade**: the band of that average.
- **Class average**:
  - per subject: the mean of the class's totals;
  - for the whole class: the mean of the pupils' averages.
- **Highest mark**: the highest total in the class (as Figma shows).
- **Chart bar** for a group: the mean of its subjects' totals.

Checked against Figma A07.3c (Chidinma, rebuilt from Wakefield's workbook) with the
workbook's grade key:
- every subject total, e.g. Mental Math 8.5 + 8 + 10 + 10 = CA 36.5 + Exam 59 = 95.5;
- Literacy 89.3 and Numeracy 82.2;
- overall 87.4%, grade B.

The card matched in the test and in the browser.

## Your answers that shaped this sprint

| Question | Your choice |
|---|---|
| Layouts | Figma's four: Classic, With subject comments, Landscape (Wakefield, grouped), Early years. Popular/normal are logged in DESIGN-GAPS until designed |
| Landscape | Subject groups and grade-only subjects; traits and homework boxes left out until built (BACKLOG) |
| PDF | Print pages: the browser's Save as PDF, no PDF library; queue and cached files in BACKLOG |
| Access and signatures | New "Print report cards" permission; class teachers preview their own class; typed names as signatures |

## What changed from Figma

- There is no frame for the **Report card settings** (layout, groups, grade only). They follow
  the scheme editor's style (DESIGN-GAPS #69).
- On A07.13, the layout tabs (Classic / Detailed / Compact) are replaced by one layout per
  level and a Layout column. **Generate reports** became **Print class** (#70).
- There is no generation queue (A07.14): cards render when opened (#71).
- The landscape page 2 leaves out effective traits and homework rating. Figma's grade key box
  disagrees with its own chips, so the card prints the school's real bands (#72).
- The plan's "popular (coloured)" and "normal" layouts have no Figma frames (#73).
- There is a new "Print report cards" row in the permissions matrix (#74).

## Not done / open

- **The Excel original is not in the repository**, so "matches the Excel original for 3
  Wakefield pupils" was checked against Figma's rebuild of it, for one pupil. Please add the
  workbook (or three pupils' numbers) and I will add them to the test.
- **The Literacy rule** (sum or mean) is still open in the brief. Figma sums every subject, so
  that is what is built.
- The **print dialog** itself was not opened in the browser pane. The A4 sizes were measured
  on screen: portrait 794 × 1123 px, and landscape 1123 × 794 px per page, with 14 subjects
  fitting one page. Please print one class to paper or PDF from Chrome or Edge.
- **Speed**: a class of 3 took about 10–20 s on the dev database. Production needs a nearby
  database. The 350 cards in 10 minutes target is tested in S17.
- Pupil photos load through `/pupils/<id>/photo`, which needs "View pupils". Every default
  group that prints cards has it.
