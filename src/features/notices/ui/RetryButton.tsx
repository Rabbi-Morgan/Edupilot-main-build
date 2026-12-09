"use client";
// "Try again" on a failed message in the log.
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { retryMessageAction } from "../actions";

export function RetryButton({ id }: { id: string }) {
  return (
    <ActionForm action={retryMessageAction} submitLabel="Try again" pendingLabel="Trying…" variant="secondary">
      <input type="hidden" name="id" value={id} />
    </ActionForm>
  );
}
