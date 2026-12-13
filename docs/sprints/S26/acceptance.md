# S26 — acceptance steps

1. **Automated checks.** `npm run check`. `tests/s26-school-addresses.test.ts` covers the address
   rules (which site, redirects, safe "next", moved paths), sign-in limited to the address's
   school, the hand-over (once, 2 minutes, never at another school), Find your school, and
   changing an address (Support refused, taken / reserved / held addresses refused, forwarding
   for 90 days, taking an old address back, audit).

2. **On your computer** (`ROOT_DOMAIN=localhost` in `.env.local`, `npm run dev`):
   - `http://wakefield.localhost:3000/sign-in` says "Sign in to Wakefield International School";
     a Wakefield Administrator signs in; a person from another school cannot.
   - `http://app.localhost:3000/` shows Find your school; typing "wake" lists Wakefield.
   - `http://app.localhost:3000/sign-in`: sign in as a Wakefield person → you land signed in at
     `http://wakefield.localhost:3000/welcome`.
   - `http://wakefield.localhost:3000/console` goes to `http://console.localhost:3000/console`.
   - `http://nowhere.localhost:3000` says "No school at this address".
   - Console → a test school → Change web address; the old address forwards to the new one.

3. **Production** after `docs/operations/school-addresses.md`: the same checks at
   `wakefield.edu-pilot.net`, `app.edu-pilot.net`, `console.edu-pilot.net`; an invitation email's
   link opens at the school's address.
