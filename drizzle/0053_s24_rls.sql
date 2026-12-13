-- S24 Console: licences, support access, operations.
--
-- The platform_* tables are central platform data: RLS on, no policy, no grant, so the school
-- app's role (edupilot_app) can never read them.
ALTER TABLE "platform_licence_invoices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_backup_runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_releases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_hosting_bills" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_alerts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_one_row" CHECK ("id" = 1);--> statement-breakpoint
INSERT INTO "platform_settings" ("id") VALUES (1) ON CONFLICT DO NOTHING;--> statement-breakpoint
ALTER TABLE "platform_releases" ADD CONSTRAINT "platform_releases_status_check" CHECK ("status" IN ('staged', 'live', 'previous'));--> statement-breakpoint
CREATE UNIQUE INDEX "platform_releases_one_live" ON "platform_releases" ("status") WHERE "status" = 'live';--> statement-breakpoint
ALTER TABLE "platform_backup_runs" ADD CONSTRAINT "platform_backup_runs_kind_check" CHECK ("kind" IN ('hourly', 'nightly', 'drill'));--> statement-breakpoint
-- Existing licences renew at the end of year one.
UPDATE "platform_licences" SET "renews_on" = "year_one_ends_on" WHERE "renews_on" IS NULL;--> statement-breakpoint
-- support_grants and support_views are tenant data: the school's Administrator reads its own
-- requests and decides them (SELECT, UPDATE), and reads what was viewed (SELECT). Only the
-- console (owner connection) creates requests and view records.
GRANT SELECT, UPDATE ON "support_grants" TO edupilot_app;--> statement-breakpoint
GRANT SELECT ON "support_views" TO edupilot_app;--> statement-breakpoint
ALTER TABLE "support_grants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "support_views" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "support_grants_current_school" ON "support_grants"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "support_views_current_school" ON "support_views"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "support_grants" ADD CONSTRAINT "support_grants_scope_check" CHECK ("scope" IN ('pupils', 'attendance', 'fees'));--> statement-breakpoint
ALTER TABLE "support_grants" ADD CONSTRAINT "support_grants_status_check" CHECK ("status" IN ('requested', 'granted', 'declined', 'cancelled'));--> statement-breakpoint
ALTER TABLE "support_grants" ADD CONSTRAINT "support_grants_hours_check" CHECK ("hours" BETWEEN 1 AND 72);
