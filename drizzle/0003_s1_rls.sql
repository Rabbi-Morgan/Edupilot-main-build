-- S1: row-level security for the new tenant tables, plus the standard groups and
-- default permissions every school starts with.
-- Policy shape copied from school_notes (drizzle/0001_tenant_rls.sql).

GRANT SELECT, INSERT, UPDATE ON "users" TO edupilot_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "groups" TO edupilot_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "user_groups" TO edupilot_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "group_permissions" TO edupilot_app;
--> statement-breakpoint
GRANT SELECT, UPDATE ON "sessions" TO edupilot_app;
--> statement-breakpoint
GRANT SELECT ON "sign_in_tokens" TO edupilot_app;
--> statement-breakpoint
-- The audit log is append-only for the app: no UPDATE, no DELETE.
GRANT SELECT, INSERT ON "audit_log" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "groups" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "user_groups" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "group_permissions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sign_in_tokens" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "users_current_school" ON "users" FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "groups_current_school" ON "groups" FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "user_groups_current_school" ON "user_groups" FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "group_permissions_current_school" ON "group_permissions" FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "sessions_current_school" ON "sessions" FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "sign_in_tokens_current_school" ON "sign_in_tokens" FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "audit_log_current_school" ON "audit_log" FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
-- Standard groups and their default permissions. Edit the VALUES lists to change the
-- defaults; "Reset to default" on the Permissions page calls the same function.
-- Defaults for Director, Administrator, Administration, Accountant and Class Teacher come
-- from the Figma Permissions matrix (A04.2). The other groups are a proposal (confirm with
-- owner, see docs/DECISIONS.md). Parent and Pupil get nothing here: what they see is
-- decided by their link to a child (S3/S11), not by these switches.
CREATE OR REPLACE FUNCTION edupilot_seed_school(target_school uuid, reset_permissions boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO groups (school_id, key, name)
  SELECT target_school, g.key, g.name
  FROM (VALUES
    ('administrator', 'Administrator'),
    ('director', 'Director / Head of School'),
    ('management', 'Management'),
    ('administration', 'Administration'),
    ('accountant', 'Accountant'),
    ('registrar', 'Registrar'),
    ('class_teacher', 'Class Teacher'),
    ('subject_teacher', 'Subject Teacher'),
    ('gate_staff', 'Gate Staff'),
    ('parent', 'Parent'),
    ('pupil', 'Pupil')
  ) AS g(key, name)
  ON CONFLICT (school_id, key) DO NOTHING;

  IF reset_permissions THEN
    DELETE FROM group_permissions WHERE school_id = target_school;
  END IF;

  INSERT INTO group_permissions (school_id, group_id, permission)
  SELECT target_school, gr.id, d.permission
  FROM (VALUES
    ('director', 'pupils.view'),
    ('director', 'results.approve'),
    ('director', 'fees.view'),
    ('director', 'payments.confirm'),
    ('director', 'users.view'),
    ('director', 'audit.view'),
    ('director', 'data.export'),
    ('administrator', 'pupils.view'),
    ('administrator', 'pupils.edit'),
    ('administrator', 'users.view'),
    ('administrator', 'users.manage'),
    ('administrator', 'audit.view'),
    ('administrator', 'data.export'),
    ('administration', 'pupils.view'),
    ('administration', 'pupils.edit'),
    ('administration', 'attendance.take'),
    ('accountant', 'fees.view'),
    ('accountant', 'payments.confirm'),
    ('class_teacher', 'pupils.view'),
    ('class_teacher', 'attendance.take'),
    ('class_teacher', 'scores.enter'),
    ('management', 'pupils.view'),
    ('management', 'results.approve'),
    ('management', 'users.view'),
    ('registrar', 'pupils.view'),
    ('registrar', 'pupils.edit'),
    ('subject_teacher', 'pupils.view'),
    ('subject_teacher', 'scores.enter'),
    ('gate_staff', 'attendance.take')
  ) AS d(group_key, permission)
  JOIN groups gr ON gr.school_id = target_school AND gr.key = d.group_key
  ON CONFLICT (group_id, permission) DO NOTHING;
END
$$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION edupilot_seed_school(uuid, boolean) TO edupilot_app;
--> statement-breakpoint
-- Every new school gets the standard groups the moment its row is inserted.
CREATE OR REPLACE FUNCTION edupilot_seed_new_school() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM edupilot_seed_school(NEW.id);
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER schools_seed_defaults AFTER INSERT ON "schools"
  FOR EACH ROW EXECUTE FUNCTION edupilot_seed_new_school();
--> statement-breakpoint
-- Schools that already exist (Wakefield).
SELECT edupilot_seed_school(id) FROM "schools";
