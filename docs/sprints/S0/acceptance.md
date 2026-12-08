# S0 — acceptance steps

Run these in PowerShell from the project folder. Expected results are under each step.

1. **Install.** `npm install`
   → Finishes without errors.

2. **All automated checks.** `npm run check`
   → Lint and type-check print no errors. Vitest prints `Test Files 3 passed` and
   `Tests 16 passed` (env validation, migrations on an empty database, tenant isolation).

3. **Start the app with one command.** `npm run dev`
   → Prints `migrations applied successfully!`, then `Ready`, with the URL http://localhost:3000.

4. **Health page.** Open http://localhost:3000
   → You are sent to `/health`. "App: Running" and "Database: Connected" (green), with
   "Answered in N ms".

5. **Database down.** Stop the app. In `.env.local`, change the password in `DATABASE_URL` to
   something wrong. Run `npm run dev:app` and open `/health`.
   → "Database: Not reachable" (red) with an error banner. Put the right password back.

6. **Missing env variable.** Rename `.env.local` to `.env.local.bak` and run `npm run dev:app`.
   → As the server starts it prints `Missing environment variable: DATABASE_URL. Copy
   .env.example to .env.local and fill in the value, then restart.` and pages do not load.
   Stop it (Ctrl+C) and rename the file back.

7. **Component preview.** Run `npm run dev` and open http://localhost:3000/dev/components.
   → Every component from the Figma Components page is shown, with its Figma node id.
   Compare it with the Figma Components page side by side.

8. **Themes.** On `/dev/components`, change "School theme" to Teal, then Rose.
   → Primary buttons, ghost buttons, brand chip, avatar and active nav item change colour.

9. **States.** Hover the buttons (darker), tab through the page with the keyboard (focus ring
   on each control), click "Open modal" (opens; Escape or Cancel closes it), click
   "Success toast" (appears bottom-right, disappears after 5 seconds).

10. **AppShell.** Open http://localhost:3000/dev/components/app-shell. Make the window narrower
    than 768 px (or use the browser's phone view).
    → Desktop: sidebar left, top bar with search, online pill, bell and avatar. Phone: header
    with title and bell, tabs at the bottom; the menu button slides the sidebar in.

11. **Tenant isolation, by hand (optional).** Read `tests/tenant-isolation.test.ts`. Comment
    out the line `await tx.execute(sql\`set local role edupilot_app\`);` in `src/db/tenant.ts`
    and run `npm test`.
    → 5 isolation tests fail (school A can now see school B). Undo the change; all pass again.

12. **Seed row.** Run `npm run db:studio` and open the `schools` table.
    → One row: Wakefield International School, slug `wakefield`.
