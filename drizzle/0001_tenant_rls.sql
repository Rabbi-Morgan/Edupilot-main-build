-- Tenant isolation, enforced by Postgres itself.
--
-- How it works (see docs/ARCHITECTURE.md):
-- 1. The app connects as the database owner, then, inside every tenant transaction,
--    switches to the restricted role "edupilot_app" with SET LOCAL ROLE.
--    Owners and superusers skip row-level security; edupilot_app does not.
-- 2. The tenant module also sets "app.school_id" for that transaction only.
-- 3. The policies below let edupilot_app see and write only rows whose school_id
--    matches that setting. If the setting is missing, nothing matches (fail closed).

-- Roles are shared by every database on the server, so only create it once.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edupilot_app') THEN
    CREATE ROLE edupilot_app NOLOGIN;
  END IF;
EXCEPTION
  -- Two databases migrating at the same moment (e.g. parallel tests) can race here.
  WHEN duplicate_object OR unique_violation THEN NULL;
END
$$;
--> statement-breakpoint
-- Lets the connecting user switch into the role with SET ROLE.
GRANT edupilot_app TO CURRENT_USER;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO edupilot_app;
--> statement-breakpoint
GRANT SELECT ON "schools" TO edupilot_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "school_notes" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "schools" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "school_notes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- A school can read only its own row.
CREATE POLICY "schools_current_school" ON "schools"
  FOR SELECT TO edupilot_app
  USING ("id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
-- REMOVABLE with school_notes. Copy this policy shape for every new tenant table.
CREATE POLICY "school_notes_current_school" ON "school_notes"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
