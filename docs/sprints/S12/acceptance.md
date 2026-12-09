# S12 — acceptance steps

1. **All automated checks.** `npm run check`
   - `s12-transport` covers the plan's acceptance: a pupil assigned to a Zone B stop gets
     "Transport · Zone B" with the Zone B fee on the invoice issued next.
   - Also: seat warnings and the full-bus refusal, moving and taking off, the manual rule, a pupil
     added after invoicing billed next term, mid-term charge and credit (credit limited to the bus
     fee left), drivers from staff, permission refusals per action, the parent's view, and tenant
     isolation of the seven new tables.
   - Vitest is blocked on this computer by Windows Application Control; GitHub CI runs it.

2. **Start the app.** `npm run dev` applies migrations 0026 and 0027.

3. **Administrator.** Menu → Transport.
   - Vehicles: add a bus with 2 seats. Drivers and assistants: pick a staff member in
     "Drivers and support" (add one on /staff/new first); a driver needs a licence date.
   - Zones and zone fees: add "Zone A" and "Zone B". No fee column shows for the Administrator.
   - Routes → Add route with the bus; on the route add a stop in each zone. Try ↑ / ↓.

4. **Zone fee.** Sign in as Administration, Director or Accountant. Zones: Edit Zone B, set a fee.

5. **Assign.** As Administration, Pupil assignment: enter a School ID, choose the Zone B stop.
   Assign a second pupil: the message says the bus is now full; a third is refused.

6. **Invoice (the acceptance).** As the Accountant or Director, Fees → Issue invoices. Open the
   Zone B pupil's invoice: it has "Transport · Zone B" with the fee.

7. **Mid-term.** As the Accountant, Mid-term join or leave: enter a charge or a credit with a
   reason; it appears on the pupil's invoice and in the audit log.

8. **Parent.** Sign in as the pupil's guardian: More shows route, zone, stop and times.
