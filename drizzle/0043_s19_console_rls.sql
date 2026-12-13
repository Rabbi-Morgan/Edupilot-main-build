-- S19 Platform Console core: security for the new tables and the new status and role rules.
--
-- platform_licences is central platform data, like the other platform_* tables: RLS on, no
-- policy, no grant, so the school app's role (edupilot_app) can never read it.
ALTER TABLE "platform_licences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- onboarding_files is tenant data: the school reads its own file (Pupils → Import). Only the
-- console (owner connection) writes it, so the school's role gets SELECT only.
GRANT SELECT ON "onboarding_files" TO edupilot_app;--> statement-breakpoint
ALTER TABLE "onboarding_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "onboarding_files_current_school" ON "onboarding_files"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);--> statement-breakpoint
-- Grace period joins the school statuses (Figma P01.7).
ALTER TABLE "schools" DROP CONSTRAINT "schools_status_check";--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_status_check" CHECK ("status" IN ('onboarding', 'active', 'grace', 'suspended'));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_grace_check" CHECK ("status" <> 'grace' OR "grace_ends_on" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "platform_owners" ADD CONSTRAINT "platform_owners_role_check" CHECK ("role" IN ('owner', 'support'));--> statement-breakpoint
ALTER TABLE "platform_licences" ADD CONSTRAINT "platform_licences_kind_check" CHECK ("kind" IN ('one_time', 'annual'));
