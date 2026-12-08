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
