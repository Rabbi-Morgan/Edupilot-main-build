-- Invitation queue: "Invite everyone waiting" marks people here; the regular job (/jobs/tick)
-- sends them in batches. users already has RLS and a table-wide grant to edupilot_app.
ALTER TABLE "users" ADD COLUMN "invite_queued_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "invite_queued_by" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_invite_queued_by_users_id_fk" FOREIGN KEY ("invite_queued_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "users_invite_queue_idx" ON "users" USING btree ("school_id","invite_queued_at");