-- "Reset to default" on the Permissions page runs edupilot_seed_school as the app role
-- (inside withSchool). Since 0005 the function also makes sure the school has a profile
-- row, so the app role needs INSERT on school_profiles. The row-level security policy from
-- 0005 still limits it to the current school. Found by tests/permissions.test.ts.
GRANT INSERT ON school_profiles TO edupilot_app;
