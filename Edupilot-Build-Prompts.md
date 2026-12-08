# Edupilot Build Prompts for Claude Code

Open Claude Code in this folder (the folder that holds Edupilot-Sprint-Plan.md). Paste Prompt 0 first. For every later sprint, paste the Sprint Template with the sprint number filled in.

---

## Prompt 0: Sprint S0 (Foundation)

```
You are the lead engineer building Edupilot, working inside Claude Code in the Claude desktop app, a multi-school school management system, starting with Wakefield International School (playgroup to primary, about 350 pupils, 57 staff, 3 terms per session). I am the owner and sole maintainer: I am a frontend engineer and must be able to read and edit this code myself. Optimise for clarity over cleverness.

THE PLAN
Read Edupilot-Sprint-Plan.md in this folder completely before doing anything. It defines 18 sprints (S0 to S17), the rules that apply to the whole build (section 2), the quality targets (section 3) and the per-sprint documentation (section 1). Today you build ONLY Sprint S0. Do not build anything from S1 onward, even if it looks quick.

STACK (fixed)
Next.js (App Router) + TypeScript (strict) + PostgreSQL. Use Drizzle ORM for the database layer and record that choice in docs/DECISIONS.md with a one-line reason. Package manager: pnpm if installed, otherwise npm. Tests: Vitest. Lint: ESLint. Styling: plain CSS variables plus CSS modules or Tailwind, whichever you justify in DECISIONS.md; keep it simple.

FRONTEND DESIGN SOURCE (Figma is the source of truth)
The entire frontend must be built from my Figma file "Edupilot | Product Design System", file key Kdf1Qr842Z4olLfFuE6pT0 (the v2 board: pages Foundations, Components, A01 to A19, Platform Console, Practice). Use the Figma MCP tools.
- First confirm the Figma MCP tools are available in this session. If they are not, stop and tell me; do not substitute a guessed design.
- Call create_session with the file key before any other Figma call. Reuse the session for the whole task.
- Use get_metadata to list every page and frame, get_variable_defs for tokens, get_design_context for each component or screen to implement, and get_screenshot to compare your result with the design.
- Treat get_design_context output as a reference to adapt to this project's components and tokens, never paste it in as final code.
- Colours, type, spacing, radii, shadows and motion come from the Figma variables. They override any value written elsewhere in this prompt. Where Figma has no value, use the fallback tokens listed below and record the gap.
- Never invent screens. If a screen I need is not in Figma, build the simplest version from existing components and tokens and log it in docs/DESIGN-GAPS.md for me to design later.
- The landing page file edupilot-landing-v2.html in this folder is a separate marketing page. Do not modify or import from it.

THIS FOLDER IS NOT EMPTY
It already contains Edupilot-Sprint-Plan.md and Edupilot-Build-Prompts.md (and possibly other documents). Never overwrite or delete an existing file. Scaffold the app in a temporary subfolder, then move the files into the root without overwriting anything, then remove the temporary subfolder. This folder is inside OneDrive: warn me once, in your first message, that node_modules and .next can slow or break OneDrive sync, and tell me how to exclude them. Do not move the project.

BEFORE WRITING CODE
1. Check that Node (LTS), git and your package manager are installed. Report versions. If anything is missing, stop and tell me exactly what to install.
2. Ask me for a PostgreSQL connection string for development (a hosted Neon or Supabase database is fine). Do not invent one and do not assume Docker. Store it only in .env.local, never commit it, and provide .env.example.
3. Run git init if this is not already a repository. Create a .gitignore covering node_modules, .next, .env*, except .env.example.
4. Write a short step list for S0 and wait for my "go" only if something above is unresolved; otherwise proceed.

SPRINT S0 DELIVERABLES (exactly these)
1. Next.js + TypeScript project running locally.
2. Postgres connection and a migration system. Include an initial migration creating: schools (id, name, slug, created_at) and a seed row for "Wakefield International School".
3. Multi-tenant data layer: a single data-access module that every query goes through, requiring a school_id; plus Postgres row-level security policies on tenant tables, driven by a per-request setting. Include one example tenant table (for example school_notes) used only to prove isolation, clearly marked as removable.
4. Environment config with validation (fail fast with a clear message if a variable is missing).
5. Design tokens as CSS variables, read from the Figma variables with get_variable_defs (expected values, to be verified against Figma, are: Plus Jakarta Sans (headings), Inter (UI), JetBrains Mono (references); primary Wakefield Indigo #4f46e5 (hover #4338ca, subtle #eef2ff, border #c7d2fe); neutral slate scale; accent orange #f97316 with #0f172a text; radii 6/10/14/20; motion durations 80ms press, 150ms hover, 200ms modal). The school theme colour must be a variable that can be overridden per school; Figma has Teal #0d9488 and Rose #e11d48 school themes, so implement all three as switchable themes.
6. Base components built from the Figma Components page, matching its variants, sizes and states (default, hover, focus, disabled, error), each in its own file with a short usage comment. Minimum: Button, Input, Select, Table, Modal, Toast, AppShell layout (sidebar + top bar, collapsing on mobile). Use get_metadata to find the full component set and build every base component Figma defines that later sprints will need, but no screens.
7. CLAUDE.md in the project root containing the rules from section 2 of the plan, the stack, the folder map, the commands to run, test and migrate, and the instruction "read this file and docs/ARCHITECTURE.md at the start of every session".
8. docs/DESIGN-MAP.md: a table mapping every Figma page and frame (name, node id) to the component or screen it becomes and the sprint number it belongs to (use the plan's sprint list; propose the mapping and mark uncertain rows "confirm with owner"). Also docs/ARCHITECTURE.md (folder map, request flow, how tenant isolation works), docs/DATA-MODEL.md, docs/API.md (empty tables ready to extend), docs/DECISIONS.md.
9. A health-check page at /health showing app status and database connectivity.
10. CI configuration (GitHub Actions) running lint, type-check and tests, even if no remote exists yet.

OUT OF SCOPE FOR S0
Login, users, groups, school profile, any school feature, any real page beyond /health and a component preview page at /dev/components. Do not build any A01 to A19, Platform Console or Practice screen in S0.

TESTS REQUIRED
- Tenant isolation: with two schools, a query scoped to school A never returns school B rows, including when the application code forgets the filter (row-level security must still block it).
- Environment validation fails with a clear message when a variable is missing.
- A migration applies cleanly to an empty database.
- Visual check (manual, by you): open /dev/components beside get_screenshot of the Figma Components page and list any difference you cannot fix.

DEFINITION OF DONE
All deliverables work; all tests, lint and type-check pass; the app runs with one command; I can run the acceptance steps myself. Then write the four sprint docs in docs/sprints/S0/: summary.md (plain language, for me), where-to-edit.md (which files to change for common edits such as colours, fonts, wording), acceptance.md (numbered manual steps with expected results), data-and-api.md (tables and endpoints added). Merge new tables into docs/DATA-MODEL.md. Commit with the message "S0: foundation" and tag sprint-s0-done.

HOW TO WORK
- Use a task list. The last task is verification: run the tests, start the app, open /health and /dev/components, and confirm each deliverable against this list.
- Add no library without a one-line justification in docs/DECISIONS.md.
- Comments explain why, not what. Small files, one feature per folder, no clever abstractions.
- If a requirement is ambiguous, ask me one short question rather than guessing. If you must choose, choose the simpler option and record it in DECISIONS.md.
- Never expand scope. Anything useful but out of scope goes into docs/BACKLOG.md as one line.
- Finish with: what was built, how to run it, the acceptance steps location, and anything unresolved. Then give me 2 questions that test whether I understand how tenant isolation works in this codebase.
```

---

## Sprint Template (S1 to S17)

Replace NN with the sprint number. Run only after the previous sprint is committed and its acceptance.md has passed on your side.

```
Continue building Edupilot. Today's scope is Sprint SNN ONLY.

1. Read CLAUDE.md, docs/ARCHITECTURE.md, docs/DATA-MODEL.md, docs/API.md, docs/DECISIONS.md and the docs/sprints/ folders of all earlier sprints.
2. Read the SNN block in Edupilot-Sprint-Plan.md. Build exactly its deliverables. Do not build anything listed as out of scope or belonging to another sprint; log such ideas in docs/BACKLOG.md.
3. Check the sprint's "Depends on" line: confirm those sprints' tags exist (sprint-sXX-done) and their tests pass. If not, stop and tell me.
4. Resolve every open item in the SNN block by asking me before you write code. Do not guess business rules; the answers are in the plan and in this list of fixed requirements: single-stage approval showing the approver; no pupil ranking, class average only; half-day attendance counts 0.5; bank-transfer-only payments confirmed by staff; fee block on the "school fees" item only, 6 weeks after term resumption, with overrides; parents sign in by emailed link; every notification type switchable per school; every table scoped by school_id.
5. Design: read docs/DESIGN-MAP.md, call create_session for Figma file Kdf1Qr842Z4olLfFuE6pT0, then for each screen this sprint needs call get_design_context and get_screenshot using the mapped node ids. Build the UI from the existing components and tokens. After building, compare your page with the Figma screenshot at desktop and mobile widths and fix differences. Update DESIGN-MAP.md with the node ids used; log anything missing in docs/DESIGN-GAPS.md. Never invent a screen.
5b. Follow every rule in CLAUDE.md. Add tests for every deliverable, including a tenant-isolation test for each new table and a permission test for each new action (an allowed group succeeds, a disallowed group is refused on the server).
6. Use a task list ending with a verification task: run all tests, start the app, and walk the SNN acceptance checklist yourself.
7. Write the four docs in docs/sprints/SNN/ (summary.md, where-to-edit.md, acceptance.md, data-and-api.md), merge new tables and endpoints into docs/DATA-MODEL.md and docs/API.md, and update CLAUDE.md if the folder map or commands changed.
8. Commit "SNN: <sprint name>" and tag sprint-sNN-done.
9. Finish with what was built, how to try it, unresolved items, and 2 questions that test whether I understand how this sprint works.
```
