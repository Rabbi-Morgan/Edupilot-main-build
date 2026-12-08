"use client";
// The two forms on the Manage user page: which groups the person is in, and whether
// their account is turned on. Not in Figma (logged in DESIGN-GAPS.md); built from the
// shared Checkbox, Button and card pattern.
import { useActionState, useEffect } from "react";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { useToast } from "@/components/Toast/Toast";
import { saveUserGroupsAction, setUserDisabledAction, type UserFormState } from "../actions";
import styles from "./access.module.css";

// Shows a toast once each time a form finishes successfully.
function useDoneToast(state: UserFormState, title: string) {
  const toast = useToast();
  useEffect(() => {
    if (state.done) toast({ tone: "success", title });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}

export function UserGroupsForm({
  userId,
  groups,
  memberOf,
  canManage,
}: {
  userId: string;
  groups: { id: string; name: string }[];
  memberOf: string[];
  canManage: boolean;
}) {
  const [state, action, pending] = useActionState<UserFormState, FormData>(saveUserGroupsAction, {});
  useDoneToast(state, "Groups saved");

  return (
    <form action={action} className={`${styles.card} ${styles.form}`}>
      <div>
        <h2 className={styles.cardTitle}>Groups</h2>
        <p className={styles.cardText}>
          A person can be in several groups. They can do everything any of their groups allows.
        </p>
      </div>
      <input type="hidden" name="userId" value={userId} />
      <div className={styles.checkList}>
        {groups.map((group) => (
          <Checkbox
            key={group.id}
            label={group.name}
            name="groupIds"
            value={group.id}
            defaultChecked={memberOf.includes(group.id)}
            disabled={!canManage}
          />
        ))}
      </div>
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      {canManage && (
        <div className={styles.formActions}>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save groups"}
          </Button>
        </div>
      )}
    </form>
  );
}

export function AccountStatusForm({ userId, disabled }: { userId: string; disabled: boolean }) {
  const [state, action, pending] = useActionState<UserFormState, FormData>(setUserDisabledAction, {});
  // Neutral wording: by the time the toast shows, `disabled` already holds the new value.
  useDoneToast(state, "Account updated");

  return (
    <form action={action} className={`${styles.card} ${styles.form}`}>
      <div>
        <h2 className={styles.cardTitle}>Account</h2>
        <p className={styles.cardText}>
          {disabled
            ? "This account is turned off. The person cannot sign in."
            : "Turning the account off signs the person out on every device and stops new sign-ins. Their records stay."}
        </p>
      </div>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="disabled" value={disabled ? "false" : "true"} />
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={styles.formActions}>
        <Button type="submit" variant={disabled ? "secondary" : "danger"} disabled={pending}>
          {disabled ? "Turn account on" : "Turn account off"}
        </Button>
      </div>
    </form>
  );
}
