CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"source" text NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"date_of_birth" date NOT NULL,
	"gender" text NOT NULL,
	"class_id" uuid,
	"class_name" text NOT NULL,
	"previous_school" text DEFAULT '' NOT NULL,
	"home_address" text DEFAULT '' NOT NULL,
	"guardian_name" text NOT NULL,
	"guardian_relationship" text DEFAULT '' NOT NULL,
	"guardian_phone" text NOT NULL,
	"guardian_email" text DEFAULT '' NOT NULL,
	"test_at" timestamp with time zone,
	"test_result" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"decline_reason" text DEFAULT '' NOT NULL,
	"pupil_id" uuid,
	"decided_at" timestamp with time zone,
	"start_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "applications_school_reference_unique" UNIQUE("school_id","reference")
);
--> statement-breakpoint
ALTER TABLE "school_profiles" ADD COLUMN "applications_open" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "school_profiles" ADD COLUMN "applications_intro" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_pupil_id_pupils_id_fk" FOREIGN KEY ("pupil_id") REFERENCES "public"."pupils"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_school_status_idx" ON "applications" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "applications_school_phone_idx" ON "applications" USING btree ("school_id","guardian_phone");