"use client";
// The second check (brief 15.3): the last four digits of the parent's phone number.
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { checkLinkDigitsAction } from "../actions";
import styles from "./viewer.module.css";

export function DigitsForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(checkLinkDigitsAction, {});
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="token" value={token} />
      <Input
        label="Last four digits of your phone number"
        name="digits"
        required
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]{4}"
        maxLength={4}
        className={styles.digits}
        error={state.error}
      />
      <Button type="submit" disabled={pending}>
        {pending ? "Checking…" : "Open report card"}
      </Button>
    </form>
  );
}
