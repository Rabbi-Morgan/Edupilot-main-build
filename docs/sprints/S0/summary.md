# S0 Foundation — summary

## What you have now

- **A running Next.js app.** `npm run dev` applies database migrations, then starts the app at
  http://localhost:3000. The root address sends you to `/health`.
- **A database with migrations.** Two tables: `schools` (Wakefield International School is
  already in it) and `school_notes`, a throwaway example used only to prove isolation.
- **Tenant isolation.** Every query on school data goes through `withSchool(schoolId, ...)` in
  `src/db/tenant.ts`. Inside, Postgres itself hides every other school's rows, even if the code
  forgets to filter. Tests prove it.
- **Environment checks.** If `DATABASE_URL` is missing, the server refuses to start and tells
  you to copy `.env.example` to `.env.local`.
- **Design tokens from Figma.** Every colour, font, radius, shadow, spacing and motion value is
  a CSS variable in `src/styles/tokens.css`. Three school themes: Indigo (default), Teal, Rose.
- **Base components** built from the Figma Components page: Button, Input, Select, Table, Modal,
  Toast, StatusChip, StatCard, Avatar, NavItem/NavSubItem, AlertBanner, ApprovalStamp,
  AuditFooter, OfflineIndicator, Icon, and the AppShell layout (sidebar + top bar on desktop;
  header, bottom tabs and slide-in menu on phones). See them at `/dev/components`.
- **`/health`**: shows the app is running and how fast the database answers.
- **CI**: GitHub Actions runs lint, type-check and all tests (with its own Postgres) on every push.
- **Docs**: `CLAUDE.md`, `docs/ARCHITECTURE.md`, `DATA-MODEL.md`, `API.md`, `DECISIONS.md`,
  `DESIGN-MAP.md` (all 255 Figma frames mapped to sprints), `DESIGN-GAPS.md`, `BACKLOG.md`.

## What changed from the plan

- Your Supabase direct address only works over IPv6, which this computer cannot reach. The
  app uses Supabase's **session pooler** address instead (same database, same password). It
  is already in your `.env.local`.
- Figma has no Modal, Toast, Select or Table component, so these were built from tokens and
  existing screen patterns and logged in `docs/DESIGN-GAPS.md`.

## Not built (by design)

Sign-in, users, groups, school profile, any school feature, any A01–A19, Platform Console or
Practice screen. Dark mode (Figma's dark set is incomplete).
