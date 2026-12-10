-- S16 mock exams. The five practice_* tables are central (like S15): RLS on, no policy, no
-- grant, so the school app's restricted role cannot read them.
ALTER TABLE "practice_mocks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_code_batches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_attempt_answers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- mock_results is tenant data: a school's own copy of its pupils' mock results. Same policy
-- shape as school_notes (drizzle/0001_tenant_rls.sql). Read and written only through
-- withSchool; results are never edited, so no UPDATE grant.
GRANT SELECT, INSERT, DELETE ON "mock_results" TO edupilot_app;--> statement-breakpoint
ALTER TABLE "mock_results" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "mock_results_current_school" ON "mock_results"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);
