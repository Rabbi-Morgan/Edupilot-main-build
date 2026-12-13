"use client";
// "Resend invitation" on the school page (Figma P01.6): a new link for the Administrator who has
// not set a password yet. The old link stops working. The new link is shown once.
import { startTransition, useActionState } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { resendInvitationAction, type ResendState } from "../actions";
import styles from "./console.module.css";

export function ResendButton({ schoolId, disabled }: { schoolId: string; disabled: boolean }) {
  const [state, run, pending] = useActionState<ResendState, FormData>(resendInvitationAction, {});
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
    >
      <input type="hidden" name="schoolId" value={schoolId} />
      <Button type="submit" disabled={pending || disabled} title={disabled ? "Every Administrator has set a password." : undefined}>
        {pending ? "Sending…" : "Resend invitation"}
      </Button>
      {(state.error || state.message) && (
        <div className={styles.popover}>
          {state.error && (
            <AlertBanner tone="danger" title="Not sent">
              {state.error}
            </AlertBanner>
          )}
          {state.message && (
            <AlertBanner tone="success" title="Invitation sent">
              {state.message} If the email does not arrive, pass on this link: <span className={styles.link}>{state.link}</span>
            </AlertBanner>
          )}
        </div>
      )}
    </form>
  );
}
