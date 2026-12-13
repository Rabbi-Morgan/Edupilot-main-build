"use client";
// "Add user" button and its modal: a staff member or a parent (Parent group). Figma has the
// button on A04.1 (2040:74) but no modal; it uses the shared Modal, Input and Checkbox
// (DESIGN-GAPS). The person gets an invitation email, sets a password and becomes Active.
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Input } from "@/components/Input/Input";
import { Modal } from "@/components/Modal/Modal";
import { useToast } from "@/components/Toast/Toast";
import { inviteUserAction, type UserFormState } from "../actions";
import styles from "./access.module.css";

export function InviteUser({ groups }: { groups: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  // A new key per opening gives a fresh, empty form each time.
  const [formKey, setFormKey] = useState(0);

  return (
    <>
      <Button
        icon="plus"
        onClick={() => {
          setFormKey((k) => k + 1);
          setOpen(true);
        }}
      >
        Add user
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add user">
        <InviteForm key={formKey} groups={groups} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}

function InviteForm({
  groups,
  onDone,
}: {
  groups: { id: string; name: string }[];
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState<UserFormState, FormData>(inviteUserAction, {});
  const toast = useToast();

  useEffect(() => {
    if (state.done) {
      toast({ tone: "success", title: "User added", body: "If you sent the invitation, they set a password from the email." });
      onDone();
    }
    // Runs once per finished submit; toast and onDone do not change what should happen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form action={action} className={styles.form}>
      <Input label="Full name" name="fullName" required autoComplete="off" />
      <Input label="Email" name="email" type="email" required autoComplete="off" />
      <Input
        label="Username (optional)"
        name="username"
        autoComplete="off"
        autoCapitalize="none"
        helper="Leave empty to use the part of the email before @. Letters, numbers, dots, dashes."
      />
      <fieldset className={`${styles.form} ${styles.fieldset}`}>
        <legend className={styles.personName}>Groups</legend>
        <div className={styles.checkList}>
          {groups.map((group) => (
            <Checkbox key={group.id} label={group.name} name="groupIds" value={group.id} />
          ))}
        </div>
      </fieldset>
      <Checkbox label="Email the invitation now (the link works for 30 days)" name="sendInvitation" defaultChecked />
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={styles.formActions}>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Add user"}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
