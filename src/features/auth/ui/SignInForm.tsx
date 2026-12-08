"use client";
// Figma A02.1 (2027:2): email field, "Send sign-in link", lock note.
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Icon } from "@/components/Icon/Icon";
import { Input } from "@/components/Input/Input";
import { requestSignInAction, type FormState } from "../actions";
import styles from "./auth-forms.module.css";

export function SignInForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestSignInAction, {});
  return (
    <form action={action} className={styles.form}>
      <Input
        label="School email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="name@school.edu.ng"
        helper="Staff and parents use the email the school has on record."
        error={state.error}
        required
        className={styles.full}
      />
      <Button type="submit" disabled={pending} className={styles.full}>
        {pending ? "Sending…" : "Send sign-in link"}
      </Button>
      <p className={styles.note}>
        <Icon name="lock" size={16} />
        No password to remember. Links expire after 10 minutes.
      </p>
    </form>
  );
}
