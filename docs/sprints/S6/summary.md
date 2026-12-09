# S6 Attendance and gate QR — summary

Goal from the plan: phone-based gate scanning with family QR codes, class teacher
confirmation, corrections, half days and an absentee list. No link to the old Google Sheets.

## What you have now

- **Gate scanner** (`/gate`, Figma A06 Gate): a full-screen dark page for a phone at the gate.
  - The camera reads the **family card QR** (S3). Phones with a built-in BarcodeDetector use
    it; others use jsQR. A **School ID** box works without the camera.
  - A family card shows **every child of the family at school, all ticked**. Untick a child
    who is not there, then press **Arrived (n)** or **Leaving (n)**.
  - **Arrived** marks the morning and the afternoon present. **Leaving** before "School day
    ends at" removes the afternoon: the day counts **0.5** ("afternoon not counted (half
    day)"). Leaving after that time changes nothing.
  - A green screen confirms the names and the time and goes back to the camera after 3.5 s.
  - "Scanned today" and "Late" counters at the top. A second scan-in keeps the first arrival
    time, so a pupil is not late twice or "less late".
  - With no internet: "No connection to the school system. Nothing was recorded." Nothing is
    queued offline (BACKLOG).
  - Gate staff land on `/gate` when they sign in; "Menu" opens the rest of the app.
- **Class register** (`/attendance/register`, A06.7): the class teacher of a class arm sees
  today's pupils, gate scans already ticked, with the scan time and Late / Half day · 0.5
  tags.
  - **Morning** tab: a tick counts the whole day (like a scan-in); untick = absent all day.
  - **Afternoon** tab: changes the afternoon only (went home at lunch).
  - **Save draft** or **Confirm register**. After confirming, or once "School day ends at"
    has passed (**auto-confirmed**), the register is read-only; changes are corrections.
  - Only the class teacher of that arm, only today. Another teacher's class is refused on the
    server.
- **Attendance monitor** (`/attendance`, A06.5): Present, Late, Absent and Registers
  confirmed for a day; a table by class with a bar, register status (Confirmed / Auto / Open)
  and the live gate feed. Pick any past day.
- **Absentees** (`/attendance/absentees`, A06.8): everyone absent or half day on a day, with
  class, mark and a **Correct** link; **Export CSV**.
- **Corrections** (`/attendance/corrections`, A06.10 / A06.11): find a pupil, pick the day,
  choose the new mark (Present, Morning only · 0.5, Afternoon only · 0.5, Absent) and type a
  **required reason**. Listed with was / now / reason / who; also in the audit log. Not for a
  future day or a closed day.
- **School setup → Attendance**: time zone (default Africa/Lagos), **Late after** (08:00) and
  **School day ends at** (14:00).
- **Open days** come from S5: no marks can be made on a weekend, holiday or a day outside a
  term ("… is not a school day").
- **Half days** count 0.5 everywhere. `attendanceTotals` (`totals.ts`) gives open days and
  days present per pupil for S8 reports and S11 parents.
- **Audit**: register saved/confirmed (old and new mark per pupil), corrections (old mark, new
  mark, reason), settings changes. Each gate mark keeps who marked it and the time.

## Acceptance (from the plan)

- "Scan a family of three, deselect one; see two present and one absent." Test
  "gate (acceptance)…" and browser steps 3–5 in `acceptance.md`.
- "An early scan-out leaves the morning only and counts 0.5." Test "early scan-out…" and step 6.
- "A scan completes under the speed target on a mid-range phone." **Not met on the dev
  database**: see "Not done / open".

## Your answers that shaped this sprint

| Question | Your choice |
|---|---|
| End of day | A school-set time: "School day ends at" (14:00) and "Late after" (08:00) in School setup; auto-confirm is worked out when a day is read, no job |
| Extras | Late tag only. Offline gate, gate devices and approved absence: BACKLOG |
| QR reader | jsQR, with the phone's built-in BarcodeDetector when it has one |
| Permissions | Scan at gate (Gate Staff, Administration, Administrator); Confirm class register (Class Teacher, own classes); Correct attendance (Administration, Management, Administrator); monitor and absentees (those three plus Director) |

## What changed from Figma

- The gate has a **family list** step (tick children) that Figma does not draw (DESIGN-GAPS #59).
- No **Send absence notices** button, notice columns or gate **Devices** card (S10 / BACKLOG, #61).
- Gate devices (A06.6), class absentees (A06.9) and approved absence (A06.12) are not built.
- The School setup **Attendance** tab has no frame (#60).

## Not done / open

- **Speed**: on the dev database (Supabase, about 1 s per query from here) a lookup takes
  about 11 s and recording 12–19 s. The work per scan is a handful of queries, so it should be
  well under the target next to a nearby database; this must be measured on a real phone in
  S17 (BACKLOG).
- The **camera** was not tested in the browser pane (it has no camera). jsQR decoded a printed
  family-card QR in about 45 ms per frame on this computer. Please try `/gate` on your phone.
- A pupil ticked only on the Afternoon tab (came at lunch) counts 0.5; ticking them on the
  Morning tab too makes it 1.
- Absence messages to parents: S10.
