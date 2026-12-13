"use client";
// Platform Console sign-in and "choose your password" forms. Same look as the school and
// Practice sign-in pages (Figma A02, Q01.1): the console has no sign-in frame (DESIGN-GAPS).
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { MIN_PASSWORD } from "@/features/auth/password-rules";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { consoleSetPasswordAction, consoleSignInAction, type ConsoleFormState } from "../actions";

function Message({ state }: { state: ConsoleFormState }) {
  if (state.error) return <p className={styles.error} role="alert">{state.error}</p>;
  return null;
}

export function ConsoleSignInForm() {
  const [state, action, pending] = useActionState<ConsoleFormState, FormData>(consoleSignInAction, {});
  return (
    <form action={action} className={styles.form}>
      <Input label="Email" name="email" type="email" autoComplete="email" required className={styles.full} />
      <Input label="Password" name="password" type="password" autoComplete="current-password" required className={styles.full} />
      <Message state={state} />
      <Button type="submit" disabled={pending} className={styles.full}>{pending ? "Signing in…" : "Sign in"}</Button>
    </form>
  );
}

export function ConsolePasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ConsoleFormState, FormData>(consoleSetPasswordAction, {});
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="token" value={token} />
      <Input
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD}
        helper={`At least ${MIN_PASSWORD} characters. Not a common password.`}
        required
        className={styles.full}
      />
      <Input label="Type it again" name="confirm" type="password" autoComplete="new-password" required className={styles.full} />
      <Message state={state} />
      <Button type="submit" disabled={pending} className={styles.full}>{pending ? "Saving…" : "Save and sign in"}</Button>
    </form>
  );
}
