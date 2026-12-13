-- S22 signatures: tenant security (copy of the school_notes policy). Rows are never changed or
-- deleted by the app (a new signature is a new row), so the role gets SELECT and INSERT only.
GRANT SELECT, INSERT ON "signatures" TO edupilot_app;--> statement-breakpoint
ALTER TABLE "signatures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "signatures_current_school" ON "signatures"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "signatures" ADD CONSTRAINT "signatures_image_size_check" CHECK (octet_length("image") <= 61440);
