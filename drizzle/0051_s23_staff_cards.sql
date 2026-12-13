-- S23 staff record fields (Figma A19.2) and staff ID cards. Generated, then edited by hand: the
-- Staff ID is filled in for existing staff before it becomes required.
ALTER TABLE "id_cards" ALTER COLUMN "pupil_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "staff_number" text;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "start_date" date;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "employment_type" text DEFAULT 'full_time' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "photo" "bytea";--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "photo_updated_at" timestamp with time zone;--> statement-breakpoint
-- Existing staff: <prefix>-S-0001, … in the order they were added, per school. The prefix is
-- the one School IDs use (src/features/pupils/school-id.ts schoolIdPrefix): the short name, else
-- the initials of the school's name (at most 5), else SCH.
UPDATE "staff" AS s
SET "staff_number" = numbered.prefix || '-S-' || lpad(numbered.n::text, 4, '0')
FROM (
  SELECT st.id,
    row_number() OVER (PARTITION BY st.school_id ORDER BY st.created_at, st.id) AS n,
    coalesce(
      nullif(upper(regexp_replace(coalesce(sp.short_name, ''), '[^A-Za-z0-9]', '', 'g')), ''),
      nullif(left(upper(regexp_replace(
        (SELECT string_agg(left(w, 1), '') FROM regexp_split_to_table(trim(sc.name), '\s+') AS w),
        '[^A-Za-z0-9]', '', 'g')), 5), ''),
      'SCH'
    ) AS prefix
  FROM "staff" st
  JOIN "schools" sc ON sc.id = st.school_id
  LEFT JOIN "school_profiles" sp ON sp.school_id = st.school_id
) AS numbered
WHERE s.id = numbered.id;--> statement-breakpoint
ALTER TABLE "staff" ALTER COLUMN "staff_number" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_number_unique" UNIQUE("school_id","staff_number");--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_employment_type_check" CHECK ("employment_type" IN ('full_time', 'part_time', 'contract'));--> statement-breakpoint
ALTER TABLE "id_cards" ADD COLUMN "staff_id" uuid;--> statement-breakpoint
ALTER TABLE "id_cards" ADD CONSTRAINT "id_cards_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "id_cards_staff_idx" ON "id_cards" USING btree ("staff_id");--> statement-breakpoint
-- A card belongs to one pupil or one staff member; each has at most one live card.
ALTER TABLE "id_cards" ADD CONSTRAINT "id_cards_one_holder" CHECK (num_nonnulls("pupil_id", "staff_id") = 1);--> statement-breakpoint
CREATE UNIQUE INDEX "id_cards_one_live_staff_card" ON "id_cards" ("staff_id") WHERE "cancelled_at" IS NULL AND "staff_id" IS NOT NULL;
