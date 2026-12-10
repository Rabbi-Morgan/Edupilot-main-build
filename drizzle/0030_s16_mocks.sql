CREATE TABLE "practice_attempt_answers" (
	"attempt_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"chosen" jsonb,
	"flagged" boolean DEFAULT false NOT NULL,
	"is_correct" boolean,
	CONSTRAINT "practice_attempt_answers_attempt_id_question_id_pk" PRIMARY KEY("attempt_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "practice_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"mock_id" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone,
	"auto_submitted" boolean DEFAULT false NOT NULL,
	"question_order" jsonb NOT NULL,
	"option_orders" jsonb NOT NULL,
	"tab_leaves" integer DEFAULT 0 NOT NULL,
	"score" integer,
	"total" integer NOT NULL,
	CONSTRAINT "practice_attempts_once" UNIQUE("account_id","mock_id")
);
--> statement-breakpoint
CREATE TABLE "practice_code_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"format_id" uuid NOT NULL,
	"school_id" uuid,
	"label" text DEFAULT '' NOT NULL,
	"valid_until" date NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practice_code_batches_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "practice_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"redeemed_by" uuid,
	"redeemed_at" timestamp with time zone,
	CONSTRAINT "practice_codes_code_hash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "practice_mocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" serial NOT NULL,
	"format_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"title" text NOT NULL,
	"minutes" integer NOT NULL,
	"question_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mock_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"pupil_id" uuid NOT NULL,
	"class_arm_id" uuid,
	"attempt_id" uuid NOT NULL,
	"exam_name" text NOT NULL,
	"subject" text NOT NULL,
	"mock_title" text NOT NULL,
	"score" integer NOT NULL,
	"total" integer NOT NULL,
	"weak_topics" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tab_leaves" integer DEFAULT 0 NOT NULL,
	"minutes_used" integer NOT NULL,
	"sat_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mock_results_attempt_id_unique" UNIQUE("attempt_id")
);
--> statement-breakpoint
ALTER TABLE "practice_attempt_answers" ADD CONSTRAINT "practice_attempt_answers_attempt_id_practice_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."practice_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_attempt_answers" ADD CONSTRAINT "practice_attempt_answers_question_id_practice_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."practice_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_account_id_practice_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."practice_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_mock_id_practice_mocks_id_fk" FOREIGN KEY ("mock_id") REFERENCES "public"."practice_mocks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_code_batches" ADD CONSTRAINT "practice_code_batches_format_id_practice_formats_id_fk" FOREIGN KEY ("format_id") REFERENCES "public"."practice_formats"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_code_batches" ADD CONSTRAINT "practice_code_batches_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_code_batches" ADD CONSTRAINT "practice_code_batches_created_by_practice_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."practice_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_codes" ADD CONSTRAINT "practice_codes_batch_id_practice_code_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."practice_code_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_codes" ADD CONSTRAINT "practice_codes_redeemed_by_practice_accounts_id_fk" FOREIGN KEY ("redeemed_by") REFERENCES "public"."practice_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_mocks" ADD CONSTRAINT "practice_mocks_format_id_practice_formats_id_fk" FOREIGN KEY ("format_id") REFERENCES "public"."practice_formats"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_mocks" ADD CONSTRAINT "practice_mocks_created_by_practice_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."practice_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mock_results" ADD CONSTRAINT "mock_results_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mock_results" ADD CONSTRAINT "mock_results_pupil_id_pupils_id_fk" FOREIGN KEY ("pupil_id") REFERENCES "public"."pupils"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mock_results" ADD CONSTRAINT "mock_results_class_arm_id_class_arms_id_fk" FOREIGN KEY ("class_arm_id") REFERENCES "public"."class_arms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "practice_codes_redeemed_idx" ON "practice_codes" USING btree ("redeemed_by");--> statement-breakpoint
CREATE INDEX "mock_results_school_pupil_idx" ON "mock_results" USING btree ("school_id","pupil_id");