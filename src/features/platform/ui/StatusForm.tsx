"use client";
// Suspend a school, or let it sign in again (Figma P01 "Suspended"; P01.m2 school detail).
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { setSchoolStatusAction } from "../actions";

export function StatusForm({ schoolId, suspended }: { schoolId: string; suspended: boolean }) {
  return (
    <ActionForm
      action={setSchoolStatusAction}
      submitLabel={suspended ? "Let the school sign in again" : "Suspend school"}
      pendingLabel="Saving…"
      variant={suspended ? "primary" : "danger"}
    >
      <input type="hidden" name="schoolId" value={schoolId} />
      <input type="hidden" name="status" value={suspended ? "active" : "suspended"} />
    </ActionForm>
  );
}
