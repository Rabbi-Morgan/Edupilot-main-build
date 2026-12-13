-- Passwords and invitations (replaces the emailed sign-in link and code).
--
-- account_links: invitations and password resets. Tenant data: policy copied from school_notes.
-- The Administrator's pages make and list invitations through withSchool(); the public pages
-- (landing, set password, forgot, reset) use the owner connection in src/features/auth/.
GRANT SELECT, INSERT, UPDATE ON "account_links" TO edupilot_app;--> statement-breakpoint
ALTER TABLE "account_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "account_links_current_school" ON "account_links"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);--> statement-breakpoint

-- user_passwords: row-level security on and NO grant to edupilot_app, on purpose. The app's
-- pages (and so any Administrator) can never read a password hash; only the sign-in code on the
-- owner connection can.
ALTER TABLE "user_passwords" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "user_passwords" FROM edupilot_app;--> statement-breakpoint

-- Existing people: nobody has a password yet, so every account that was "active" (signed in
-- with the old email link) becomes "invited". Disabled accounts stay disabled. No account is
-- deleted. The Administrator sends each person an invitation from Access → Users.
UPDATE "users" SET "status" = 'invited' WHERE "status" = 'active';--> statement-breakpoint

-- Sessions opened with the old email link end now, so everyone comes back in through the new
-- password sign-in. The first Administrator gets a link from `npm run admin:create`.
UPDATE "sessions" SET "revoked_at" = now() WHERE "revoked_at" IS NULL;
