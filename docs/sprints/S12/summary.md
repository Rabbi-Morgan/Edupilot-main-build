# S12 Transport: summary

Status: built; lint and types pass locally; tests run in GitHub CI. Details in where-to-edit,
acceptance and data-and-api.

## What was built
- Buses (`/transport/vehicles`): plate, pupil seats, make and model, last service, on or off the road.
  A bus cannot be given fewer seats than the pupils already on it.
- Drivers and assistants (`/transport/crew`): picked from staff records in the "Drivers and support"
  category (owner's choice). A driver needs a licence expiry date; the page flags licences that
  expire within 30 days or have expired.
- Zones and zone fees (`/transport/zones`): zones group the stops; each zone has a fee per term.
  The Administrator names zones but never sees or sets fees; Director, Administration and
  Accountant set them.
- Routes and stops (`/transport`, `/transport/routes/new`, `/transport/routes/[id]`): a route has one
  bus and ordered stops, each in a zone, with morning and afternoon times. Up / down buttons
  reorder stops; a stop in use cannot be removed.
- Pupil assignment (`/transport/assignments`): pupil, route, stop and the day they start. Warnings at
  80% and 95% of seats; a full bus refuses another pupil (owner's choice). Assigning a pupil who is
  already on a bus moves them; "Take off" ends the assignment on a chosen day.
- Billing: when the Accountant issues a term's invoices, every pupil on a bus gets a line
  "Transport · <zone>" with the zone fee. The line never blocks results. A pupil put on a bus after
  this term's invoices were issued is billed on the next term's invoice (owner's choice).
- Mid-term rule (on the zones page): "Full term fee" (default) or "Accountant decides for late
  joiners" (only pupils on the bus from the first day of term are billed automatically).
- Mid-term join or leave (`/transport/mid-term`): the Accountant enters a charge (a new fee line) or a
  credit (an adjustment against the bus fee line) with a reason. The Director views the list.
- Parent portal: More shows the child's route, zone, stop and pick-up / drop-off times.
- Admin route overview: the routes list with bus, driver, stops, pupils of seats and status.
- Tables `vehicles`, `bus_crew`, `transport_zones`, `routes`, `route_stops`,
  `transport_assignments`, `transport_changes` (RLS, migrations 0026, 0027). Five permissions.

## Out of scope (BACKLOG)
Scan on / off the bus, late-bus messages, live tracking, route optimisation, "asked for transport"
requests, the class teacher's view of their own pupils' buses.

## Browser QA (qa-demo school, dropped afterwards)
Administrator added a 2-seat bus and a zone; the zones page showed no fee columns. Administration
saw fees and the mid-term rule, set Zone B to ₦90,000, assigned one pupil to a Zone B stop and a
second to a Zone A (free) stop; the second assignment reported "now full" and the page showed the
full banner, with "· full" on every stop choice. The Director issued invoices: the Zone B pupil's
invoice read School fees ₦185,000 + Transport · Zone B · Lekki ₦90,000 = ₦275,000; the Zone A pupil
had no bus line. The Director saw the mid-term page read-only.
