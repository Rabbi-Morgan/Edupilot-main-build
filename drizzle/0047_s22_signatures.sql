CREATE TABLE "signatures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"image" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "class_approvals" ADD COLUMN "class_teacher_signature_id" uuid;--> statement-breakpoint
ALTER TABLE "class_approvals" ADD COLUMN "director_signature_id" uuid;--> statement-breakpoint
ALTER TABLE "signatures" ADD CONSTRAINT "signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signatures" ADD CONSTRAINT "signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "signatures_user_idx" ON "signatures" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "class_approvals" ADD CONSTRAINT "class_approvals_class_teacher_signature_id_signatures_id_fk" FOREIGN KEY ("class_teacher_signature_id") REFERENCES "public"."signatures"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_approvals" ADD CONSTRAINT "class_approvals_director_signature_id_signatures_id_fk" FOREIGN KEY ("director_signature_id") REFERENCES "public"."signatures"("id") ON DELETE set null ON UPDATE no action;