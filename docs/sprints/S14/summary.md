# S14 Promotion and session rollover: summary

Status: built; lint and types pass locally; tests run in GitHub CI. Details in where-to-edit,
acceptance and data-and-api. The owner's answers are in `paused.md` (asked 2026-12-09).

## Owner's choices
- **Rules per level:** pass mark and required subjects for Early years, Primary, Junior and
  Senior. A level with no saved rule uses its report scheme's pass mark.
- **Approved terms only** count in the yearly average. With 2 approved terms the average is
  over those 2 and the screen says "Based on 2 of 3 terms".
- **Suggested repeat:** yearly average below the pass mark, or below it in any required subject.
- **The Director decides:** only the Director changes an outcome (always with a reason,
  audited), confirms promotion, undoes it and locks it.
- **Undo** until the Director locks it, and never once the new session's first term opens.

## What was built
- **Rules page** (`/promotion/rules`): pass mark and required subjects per level; for each
  class, the class it moves to, or "Graduate (leaves the school)".
- **Promotion run** (`/promotion`, Figma A10.d1):
  - "Make proposal" works out every active pupil's yearly average from the approved terms of
    the session and suggests promote or repeat. Early years (rubric) pupils and pupils with no
    approved term are marked "Needs decision";
  - until the third term closes the proposal is a preview, and the banner says how many classes
    each term has approved;
  - counts (pupils, promote, repeat, graduate) and one row per class arm with its review status;
  - "New session" card when the next session does not exist yet (the S2 form, reused);
  - "Confirm all classes" applies the promotion.
- **Class review** (`/promotion/review/[armId]`, Figma A10.d2): each pupil's yearly average, the
  terms used, which required subject is below the pass mark, the suggestion, the Director's
  decision and reason, and the arm for next session. "Change" opens the outcome form (Director)
  and the arm choice (management: reshuffle between arms). "Confirm this class" marks it reviewed.
- **Apply:** promoted pupils move to their chosen arm of the next class, repeaters to an arm of
  the same class, pupils of a graduating class become "Graduated". A move to a new level gives
  the pupil that level's subjects. Results stay with the arm they were entered in, so report
  cards and history are unchanged.
- **Undo and lock:** undo puts every pupil back (class, status, subjects); lock ends undo.
- **History** (`/promotion/history`): every applied run, per class: moved up, repeated,
  graduated, where they went, and the repeaters with the reason.
- **Graduated pupils** show a "Graduated" chip in the pupil list and record, are left out of
  class lists, families, transport and the next proposal.

## Not built (BACKLOG / DESIGN-GAPS)
- Automatic arm balancing by gender and score; bulk arm moves (one select per pupil today).
- A "needs decision" band near the pass mark (today only early years and no-result pupils).
- Class teacher and parent views of promotion history; the parent portal still lists a
  graduated child.
- Figma's "Save progress" (every change saves at once) and "Online · synced".
