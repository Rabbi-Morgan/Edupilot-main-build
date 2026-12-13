-- Platform Console: row-level security for the owner tables, and the school status rule.
--
-- platform_owners, platform_sessions, platform_tokens and platform_audit are central platform
-- data (like the practice and operations tables): RLS on, no policy, no grant, so the school
-- app's restricted role (edupilot_app, used by withSchool) can never read them. Only
-- src/features/platform/ uses them, on the owner connection.
ALTER TABLE "platform_owners" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_audit" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_status_check" CHECK ("status" IN ('onboarding', 'active', 'suspended'));
