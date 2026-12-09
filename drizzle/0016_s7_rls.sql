-- S7 results: grants and row-level security for the seven new tables (copy of the
-- school_notes policy), and the seed function with the new permission:
--   results.edit_any  Edit any score or comment: Administrator (plan S7; owner's choice)
-- Enter scores (Class Teacher, Subject Teacher) and Approve results (Director, Management)
-- are unchanged.
GRANT SELECT, INSERT, UPDATE, DELETE ON "report_schemes" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "report_schemes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "report_schemes_current_school" ON "report_schemes"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "term_schemes" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "term_schemes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "term_schemes_current_school" ON "term_schemes"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "subject_results" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "subject_results" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "subject_results_current_school" ON "subject_results"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "result_sheets" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "result_sheets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "result_sheets_current_school" ON "result_sheets"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "class_approvals" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "class_approvals" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "class_approvals_current_school" ON "class_approvals"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "pupil_comments" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "pupil_comments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "pupil_comments_current_school" ON "pupil_comments"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "result_history" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "result_history" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "result_history_current_school" ON "result_history"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
-- Same function as 0014 with results.edit_any. Never edit 0014; copy the newest version.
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
    ('director', 'school.manage'),
    ('director', 'staff.manage'),
    ('director', 'admissions.view'),
    ('administrator', 'pupils.view'),
    ('administrator', 'pupils.edit'),
    ('administrator', 'users.view'),
    ('administrator', 'users.manage'),
    ('administrator', 'audit.view'),
    ('administrator', 'data.export'),
    ('administrator', 'school.manage'),
    ('administrator', 'staff.manage'),
    ('administrator', 'admissions.view'),
    ('administrator', 'admissions.manage'),
    ('administration', 'pupils.view'),
    ('administration', 'pupils.edit'),
    ('administration', 'staff.manage'),
    ('administration', 'admissions.view'),
    ('administration', 'admissions.manage'),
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
    ('registrar', 'admissions.view'),
    ('registrar', 'admissions.manage'),
    ('subject_teacher', 'pupils.view'),
    ('subject_teacher', 'scores.enter'),
    ('administrator', 'calendar.staff'),
    ('director', 'calendar.staff'),
    ('management', 'calendar.staff'),
    ('administration', 'calendar.staff'),
    ('accountant', 'calendar.staff'),
    ('registrar', 'calendar.staff'),
    ('class_teacher', 'calendar.staff'),
    ('subject_teacher', 'calendar.staff'),
    ('gate_staff', 'calendar.staff'),
    ('administrator', 'calendar.manage'),
    ('administration', 'calendar.manage'),
    ('director', 'calendar.manage'),
    ('director', 'calendar.approve'),
    ('administrator', 'calendar.approve'),
    ('gate_staff', 'attendance.gate'),
    ('administration', 'attendance.gate'),
    ('administrator', 'attendance.gate'),
    ('administration', 'attendance.correct'),
    ('management', 'attendance.correct'),
    ('administrator', 'attendance.correct'),
    ('administration', 'attendance.view'),
    ('management', 'attendance.view'),
    ('administrator', 'attendance.view'),
    ('director', 'attendance.view'),
    ('administrator', 'results.edit_any')
  ) AS d(group_key, permission)
  JOIN groups gr ON gr.school_id = target_school AND gr.key = d.group_key
  ON CONFLICT (group_id, permission) DO NOTHING;

  -- S2: an empty profile, so the School profile page always has a row to edit.
  INSERT INTO school_profiles (school_id) VALUES (target_school)
  ON CONFLICT (school_id) DO NOTHING;

  -- S2: default grade bands (Figma A07.6), only if the school has none yet.
  IF NOT EXISTS (SELECT 1 FROM grade_bands WHERE school_id = target_school) THEN
    INSERT INTO grade_bands (school_id, grade, min_score, max_score, remark)
    VALUES
      (target_school, 'A', 70, 100, 'Excellent'),
      (target_school, 'B', 60, 69, 'Very good'),
      (target_school, 'C', 50, 59, 'Good'),
      (target_school, 'D', 45, 49, 'Fair'),
      (target_school, 'E', 40, 44, 'Pass'),
      (target_school, 'F', 0, 39, 'Needs support');
  END IF;

  -- S2: default early-years rubric scale (Figma A07.20), lowest first.
  IF NOT EXISTS (SELECT 1 FROM rubric_levels WHERE school_id = target_school) THEN
    INSERT INTO rubric_levels (school_id, position, label, meaning)
    VALUES
      (target_school, 1, 'Emerging', 'Needs support'),
      (target_school, 2, 'Developing', 'Working towards expectations'),
      (target_school, 3, 'Secure', 'Meets expectations'),
      (target_school, 4, 'Exceeding', 'Beyond expectations');
  END IF;
END
$$;
--> statement-breakpoint
-- Existing schools get the new permission. Adds missing rows only.
SELECT edupilot_seed_school(id) FROM "schools";
