# S12 — data and API

## Tables (migrations 0026, 0027)

| Table | Columns | Notes |
|---|---|---|
| vehicles | id, school_id, plate (unique per school), capacity, make_model, status (active / off_road), last_service_on, created_at, updated_at | a bus |
| bus_crew | id, school_id, staff_id (unique), role (driver / assistant), licence_expires_on, vehicle_id, created_at | a staff member on a bus |
| transport_zones | id, school_id, name (unique), fee_per_term, created_at, updated_at | fee in whole naira; 0 = free |
| routes | id, school_id, name (unique), vehicle_id, created_at, updated_at | one bus per route |
| route_stops | id, school_id, route_id, zone_id (restrict), name, position, morning_at, afternoon_at, created_at | ordered stops |
| transport_assignments | id, school_id, pupil_id, route_id, stop_id, term_id, effective_on, status (active / ended), ended_on, created_by, created_at | one active row per pupil (partial unique index); history kept |
| transport_changes | id, school_id, pupil_id, kind (join / leave), route_name, effective_on, amount (signed), reason, invoice_line_id, entered_by, entered_by_name, created_at | the Accountant's mid-term lines |

All have RLS (`<table>_current_school`) and grants to `edupilot_app`.
`school_profiles` gained `bus_mid_term_rule` (full_term / manual, default full_term).

## Permissions

| Key | Default groups | Meaning |
|---|---|---|
| transport.manage | Administrator | Set up buses, routes and zones |
| transport.view | Administrator, Director, Administration | See transport |
| transport.assign | Administrator, Administration | Put pupils on buses |
| transport.fees | Director, Administration, Accountant | Set zone fees and the mid-term rule |
| transport.midterm | Accountant | Enter mid-term bus charges and credits |

## Pages

| Route | Permission | Purpose |
|---|---|---|
| /transport | `transport.view` / `.manage` / `.assign` | Routes overview. Figma A12.d1 |
| /transport/routes/new | `transport.manage` | Add a route |
| /transport/routes/[id] | as /transport | Stops, pupils, bus and driver. Figma A12.d2 |
| /transport/vehicles?edit= | as /transport (edit: `.manage`) | Figma A12.d3 |
| /transport/crew?edit= | as /transport (edit: `.manage`) | Figma A12.d4 |
| /transport/zones?edit= | as /transport, or `transport.fees` | Fees only with `transport.fees`. Figma A12.d5 |
| /transport/assignments | as /transport | Figma A12.d6 |
| /transport/mid-term | `transport.midterm`, or `fees.view` + `transport.view` | Figma A12.d7 |

## Server actions (`src/features/transport/actions.ts`)

| Action | Permission | Audit |
|---|---|---|
| saveVehicleAction | `transport.manage` | `vehicle.added`, `vehicle.changed` |
| saveCrewAction | `transport.manage` | `bus_crew.added`, `bus_crew.changed` |
| saveZoneAction | `transport.manage` | `zone.added`, `zone.renamed` |
| saveRouteAction | `transport.manage` | `route.added`, `route.changed` |
| addStopAction, moveStopAction, removeStopAction | `transport.manage` | `route_stop.added`, `.moved`, `.removed` |
| saveZoneFeeAction | `transport.fees` | `zone.fee_changed` |
| saveMidTermRuleAction | `transport.fees` | `transport.mid_term_rule_changed` |
| assignPupilAction | `transport.assign` | `transport.assigned`, `transport.moved` |
| endAssignmentAction | `transport.assign` | `transport.ended` |
| addMidTermChangeAction | `transport.midterm` | `transport.mid_term_line` |

`issueInvoices()` (S9) now adds the bus line; its audit record is unchanged.
