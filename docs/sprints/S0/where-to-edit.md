# S0 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| A colour (any) | `src/styles/tokens.css` | Names match the Figma variables. Components only use variables. |
| The Indigo / Teal / Rose theme colours | `src/styles/tokens.css` → `:root` (Indigo), `[data-theme="teal"]`, `[data-theme="rose"]` | Only the `--brand-*` variables change per theme. |
| Add a school theme | `src/styles/tokens.css`: copy the `[data-theme="teal"]` block | Add it to `THEMES` in `src/app/dev/components/ThemeSwitcher.tsx` to preview it. |
| Which theme the app uses | `src/app/layout.tsx` → `data-theme` | S2 will read it from school settings. |
| Fonts | `src/app/fonts.ts` (which fonts load), `src/styles/tokens.css` → `--font-*` | |
| Text sizes (h1, body, caption…) | `src/styles/typography.css` | |
| Spacing, radius, shadows, animation speed | `src/styles/tokens.css` | |
| A component's look | `src/components/<Name>/<Name>.module.css` | |
| A component's behaviour or wording | `src/components/<Name>/<Name>.tsx` | Usage example at the top of each file. |
| Add an icon | `src/components/Icon/icons.ts` | Paste the SVG's inner markup from Figma; replace `#475569` with `currentColor`. |
| Sidebar, top bar, bottom tabs | `src/components/AppShell/` | Mobile breakpoint is 767 px in `AppShell.module.css`. |
| The /health page text | `src/app/health/page.tsx` | |
| The component preview page | `src/app/dev/components/Gallery.tsx` | |
| Environment variables | `src/config/env.ts` (add to `REQUIRED`) and `.env.example` | |
| Database connection | `.env.local` → `DATABASE_URL` | Never commit it. |
| A table | `src/db/schema/<table>.ts`, then `npm run db:generate` | See the checklist in `docs/ARCHITECTURE.md`. |
| Row-level security rules | a new SQL file in `drizzle/` (`npx drizzle-kit generate --custom --name=...`) | Never edit a migration that has already run. |
| Remove the `school_notes` example | see the comment at the top of `src/db/schema/school-notes.ts` | |
| CI steps | `.github/workflows/ci.yml` | |
