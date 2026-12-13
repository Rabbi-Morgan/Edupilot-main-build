CREATE TABLE "platform_old_addresses" (
	"slug" text PRIMARY KEY NOT NULL,
	"school_id" uuid NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"forwards_until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "handover_hash" text;--> statement-breakpoint
ALTER TABLE "platform_old_addresses" ADD CONSTRAINT "platform_old_addresses_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_handover_hash_unique" UNIQUE("handover_hash");