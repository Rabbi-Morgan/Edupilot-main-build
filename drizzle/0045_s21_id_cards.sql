CREATE TABLE "id_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"pupil_id" uuid NOT NULL,
	"qr_token" text NOT NULL,
	"replaces_id" uuid,
	"cancelled_at" timestamp with time zone,
	"print_count" integer DEFAULT 0 NOT NULL,
	"last_printed_at" timestamp with time zone,
	"last_printed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "id_cards_qr_token_unique" UNIQUE("qr_token")
);
--> statement-breakpoint
ALTER TABLE "school_profiles" ADD COLUMN "id_card_design" text DEFAULT 'classic' NOT NULL;--> statement-breakpoint
ALTER TABLE "id_cards" ADD CONSTRAINT "id_cards_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "id_cards" ADD CONSTRAINT "id_cards_pupil_id_pupils_id_fk" FOREIGN KEY ("pupil_id") REFERENCES "public"."pupils"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "id_cards" ADD CONSTRAINT "id_cards_last_printed_by_users_id_fk" FOREIGN KEY ("last_printed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "id_cards_pupil_idx" ON "id_cards" USING btree ("pupil_id");