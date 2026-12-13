-- S25 platform audit and data export and erasure (Figma P05, P06).
-- The new platform_* tables are central platform data: RLS on, no policy, no grant, so the
-- school app's role (edupilot_app) can never read them. The console reads them on the owner
-- connection.
ALTER TABLE "platform_exports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_erasures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_exports" ADD CONSTRAINT "platform_exports_scope_check" CHECK ("scope" IN ('full', 'pupils', 'results'));--> statement-breakpoint
ALTER TABLE "platform_exports" ADD CONSTRAINT "platform_exports_status_check" CHECK ("status" IN ('preparing', 'ready', 'failed'));--> statement-breakpoint
ALTER TABLE "platform_erasures" ADD CONSTRAINT "platform_erasures_status_check" CHECK ("status" IN ('hold', 'cancelled', 'erased'));--> statement-breakpoint
-- One open erasure request per school.
CREATE UNIQUE INDEX "platform_erasures_one_open" ON "platform_erasures" ("school_id") WHERE "status" = 'hold';--> statement-breakpoint
-- Figma P05 "Entries are written by the system. Not even the Owner can change them." The trigger
-- refuses every UPDATE and DELETE on platform_audit, for every role, the owner connection
-- included. The one exception is an erasure (features/platform/erasure.ts), which removes the
-- erased school's entries inside its own transaction after `SET LOCAL edupilot.audit_erasure = 'on'`,
-- then writes the fact of the erasure as a new entry.
CREATE OR REPLACE FUNCTION edupilot_platform_audit_read_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('edupilot.audit_erasure', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'platform_audit entries cannot be changed or deleted';
END;
$$;--> statement-breakpoint
CREATE TRIGGER platform_audit_read_only BEFORE UPDATE OR DELETE ON "platform_audit"
  FOR EACH ROW EXECUTE FUNCTION edupilot_platform_audit_read_only();--> statement-breakpoint
-- A school row is deleted only by an erasure, which removes its audit entries first; anything
-- else would try to set them to null and be refused by the trigger above.
ALTER TABLE "platform_audit" DROP CONSTRAINT "platform_audit_school_id_schools_id_fk";--> statement-breakpoint
ALTER TABLE "platform_audit" ADD CONSTRAINT "platform_audit_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;
