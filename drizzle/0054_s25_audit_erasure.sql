CREATE TABLE "platform_erasures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid,
	"school_name" text NOT NULL,
	"signed_by" text NOT NULL,
	"signed_on" date NOT NULL,
	"letter" "bytea",
	"letter_type" text,
	"letter_name" text,
	"recorded_by" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"hold_ends_on" date NOT NULL,
	"export_id" uuid,
	"status" text DEFAULT 'hold' NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancel_reason" text,
	"final_export_ready_at" timestamp with time zone,
	"final_export_downloaded_at" timestamp with time zone,
	"erased_at" timestamp with time zone,
	"erased_by" text,
	"certificate_number" text,
	"backups_clear_on" date,
	"rows_deleted" integer,
	CONSTRAINT "platform_erasures_certificate_number_unique" UNIQUE("certificate_number")
);
--> statement-breakpoint
CREATE TABLE "platform_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"scope" text NOT NULL,
	"status" text DEFAULT 'preparing' NOT NULL,
	"is_final" boolean DEFAULT false NOT NULL,
	"requested_by" uuid,
	"requested_by_name" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"file_name" text,
	"file" "bytea",
	"size_bytes" integer,
	"row_count" integer,
	"error" text,
	"downloaded_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "platform_erasures" ADD CONSTRAINT "platform_erasures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_erasures" ADD CONSTRAINT "platform_erasures_export_id_platform_exports_id_fk" FOREIGN KEY ("export_id") REFERENCES "public"."platform_exports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_exports" ADD CONSTRAINT "platform_exports_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_exports" ADD CONSTRAINT "platform_exports_requested_by_platform_owners_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."platform_owners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "platform_exports_school_idx" ON "platform_exports" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "platform_exports_status_idx" ON "platform_exports" USING btree ("status");