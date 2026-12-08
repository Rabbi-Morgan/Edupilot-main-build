-- S3 people records: grants, row-level security (copy of the school_notes policy) and the
-- seed function with the new "Manage staff records" permission (Administrator, Director,
-- Administration).
GRANT SELECT, INSERT, UPDATE, DELETE ON "families", "guardians", "pupils", "pupil_subjects", "staff", "arm_class_teachers", "subject_teachers" TO edupilot_app;
--> statement-breakpoint
ALTER TABLE "families" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "guardians" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "pupils" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "pupil_subjects" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "staff" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "arm_class_teachers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "subject_teachers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "families_current_school" ON "families"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "guardians_current_school" ON "guardians"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "pupils_current_school" ON "pupils"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "pupil_subjects_current_school" ON "pupil_subjects"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "staff_current_school" ON "staff"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "arm_class_teachers_current_school" ON "arm_class_teachers"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "subject_teachers_current_school" ON "subject_teachers"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
-- Same function as 0005 plus staff.manage. Never edit 0005; copy the newest version.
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
    ('administrator', 'pupils.view'),
    ('administrator', 'pupils.edit'),
    ('administrator', 'users.view'),
    ('administrator', 'users.manage'),
    ('administrator', 'audit.view'),
    ('administrator', 'data.export'),
    ('administrator', 'school.manage'),
    ('administrator', 'staff.manage'),
    ('administration', 'pupils.view'),
    ('administration', 'pupils.edit'),
    ('administration', 'attendance.take'),
    ('administration', 'staff.manage'),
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
