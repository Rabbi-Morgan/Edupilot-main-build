-- S15 Edupilot Practice: central tables with no school_id (docs/DECISIONS.md, S15).
-- Row-level security is ON with NO policy and NO grant for edupilot_app, so the school
-- app's restricted role (withSchool) can never read or change practice data. Only the
-- owner connection used by src/features/practice/ reaches these tables.
ALTER TABLE "practice_accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_formats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_passages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_imports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_questions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_answers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_school_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Starter exam formats so the bank and the import have something to point at. The practice
-- team renames or adds more on the Exam formats page.
INSERT INTO "practice_formats" ("name", "category", "for_class") VALUES
  ('BECE', 'national', 'JSS 3'),
  ('WAEC', 'national', 'SS 3'),
  ('NECO', 'national', 'SS 3'),
  ('Common Entrance', 'school', 'Primary 6'),
  ('Cambridge Checkpoint', 'international', 'Year 9')
ON CONFLICT ("name") DO NOTHING;
