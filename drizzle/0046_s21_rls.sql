-- S21 ID cards: tenant security for id_cards (copy of the school_notes policy) and the rules.
GRANT SELECT, INSERT, UPDATE ON "id_cards" TO edupilot_app;--> statement-breakpoint
ALTER TABLE "id_cards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "id_cards_current_school" ON "id_cards"
  FOR ALL TO edupilot_app
  USING ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK ("school_id" = nullif(current_setting('app.school_id', true), '')::uuid);--> statement-breakpoint
-- A pupil has at most one card the gate accepts.
CREATE UNIQUE INDEX "id_cards_one_live_card" ON "id_cards" ("pupil_id") WHERE "cancelled_at" IS NULL;--> statement-breakpoint
ALTER TABLE "school_profiles" ADD CONSTRAINT "school_profiles_id_card_design_check" CHECK ("id_card_design" IN ('classic', 'bold', 'landscape'));
