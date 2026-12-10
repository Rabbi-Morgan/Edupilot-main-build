CREATE TABLE "promotion_arm_reviews" (
	"school_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"arm_id" uuid NOT NULL,
	"confirmed_by" uuid,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promotion_arm_reviews_run_id_arm_id_pk" PRIMARY KEY("run_id","arm_id")
);
--> statement-breakpoint
CREATE TABLE "promotion_pupils" (
	"school_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"pupil_id" uuid NOT NULL,
	"from_arm_id" uuid,
	"average" numeric(5, 1),
	"terms_used" integer DEFAULT 0 NOT NULL,
	"below_required" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"suggested" text NOT NULL,
	"decision" text,
	"reason" text DEFAULT '' NOT NULL,
	"to_arm_id" uuid,
	"applied_outcome" text,
	"old_status" text,
	"old_subject_ids" jsonb,
	CONSTRAINT "promotion_pupils_run_id_pupil_id_pk" PRIMARY KEY("run_id","pupil_id")
);
--> statement-breakpoint
CREATE TABLE "promotion_rules" (
	"school_id" uuid NOT NULL,
	"level" text NOT NULL,
	"pass_mark" integer NOT NULL,
	"required_subject_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promotion_rules_school_id_level_pk" PRIMARY KEY("school_id","level")
);
--> statement-breakpoint
CREATE TABLE "promotion_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"next_session_id" uuid,
	"status" text DEFAULT 'draft' NOT NULL,
	"proposed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"proposed_by" uuid,
	"applied_at" timestamp with time zone,
	"applied_by" uuid,
	"locked_at" timestamp with time zone,
	"locked_by" uuid,
	CONSTRAINT "promotion_runs_school_session_unique" UNIQUE("school_id","session_id")
);
--> statement-breakpoint
CREATE TABLE "promotion_steps" (
	"school_id" uuid NOT NULL,
	"class_id" uuid PRIMARY KEY NOT NULL,
	"next_class_id" uuid,
	"graduates" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "promotion_arm_reviews" ADD CONSTRAINT "promotion_arm_reviews_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_arm_reviews" ADD CONSTRAINT "promotion_arm_reviews_run_id_promotion_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."promotion_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_arm_reviews" ADD CONSTRAINT "promotion_arm_reviews_arm_id_class_arms_id_fk" FOREIGN KEY ("arm_id") REFERENCES "public"."class_arms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_arm_reviews" ADD CONSTRAINT "promotion_arm_reviews_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_pupils" ADD CONSTRAINT "promotion_pupils_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_pupils" ADD CONSTRAINT "promotion_pupils_run_id_promotion_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."promotion_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_pupils" ADD CONSTRAINT "promotion_pupils_pupil_id_pupils_id_fk" FOREIGN KEY ("pupil_id") REFERENCES "public"."pupils"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_pupils" ADD CONSTRAINT "promotion_pupils_from_arm_id_class_arms_id_fk" FOREIGN KEY ("from_arm_id") REFERENCES "public"."class_arms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_pupils" ADD CONSTRAINT "promotion_pupils_to_arm_id_class_arms_id_fk" FOREIGN KEY ("to_arm_id") REFERENCES "public"."class_arms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_rules" ADD CONSTRAINT "promotion_rules_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_rules" ADD CONSTRAINT "promotion_rules_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_runs" ADD CONSTRAINT "promotion_runs_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_runs" ADD CONSTRAINT "promotion_runs_session_id_academic_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."academic_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_runs" ADD CONSTRAINT "promotion_runs_next_session_id_academic_sessions_id_fk" FOREIGN KEY ("next_session_id") REFERENCES "public"."academic_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_runs" ADD CONSTRAINT "promotion_runs_proposed_by_users_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_runs" ADD CONSTRAINT "promotion_runs_applied_by_users_id_fk" FOREIGN KEY ("applied_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_runs" ADD CONSTRAINT "promotion_runs_locked_by_users_id_fk" FOREIGN KEY ("locked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_steps" ADD CONSTRAINT "promotion_steps_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_steps" ADD CONSTRAINT "promotion_steps_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotion_steps" ADD CONSTRAINT "promotion_steps_next_class_id_classes_id_fk" FOREIGN KEY ("next_class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "promotion_pupils_school_idx" ON "promotion_pupils" USING btree ("school_id");