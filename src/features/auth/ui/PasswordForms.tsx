"use client";
// "Set your password" (invitation and reset pages) and "Forgot password". Not in Figma
// (DESIGN-GAPS #155): built with the A02 sign-in layout and the Practice Q01 password fields.
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { MIN_PASSWORD } from "../password-rules";
import { acceptInvitationAction, forgotPasswordAction, resetPasswordAction, type FormState } from "../actions";
import styles from "./auth-forms.module.css";

// The link is used up only when this form is sent with an acceptable password.
export function SetPasswordForm({ token, kind }: { token: string; kind: "invitation" | "reset" }) {
  const [state, action, pending] = useActionState<FormState, FormData>(kind === "invitation" ? acceptInvitationAction : resetPasswordAction, {});
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="token" value={token} />
      <Input
        label={kind === "invitation" ? "Choose a password" : "New password"}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD}
        helper={`At least ${MIN_PASSWORD} characters. A short sentence is easy to remember and hard to guess.`}
        required
        className={styles.full}
      />
      <Input label="Type it again" name="confirm" type="password" autoComplete="new-password" error={state.error} required className={styles.full} />
      <Button type="submit" disabled={pending} className={styles.full}>
        {pending ? "Saving…" : kind === "invitation" ? "Set password and sign in" : "Save password and sign in"}
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(forgotPasswordAction, {});
  if (state.message) {
    return (
      <div className={styles.form}>
        <p className={styles.message} role="status">
          {state.message}
        </p>
        <p className={styles.links}>
          <Link href="/sign-in">Back to sign in</Link>
        </p>
      </div>
    );
  }
  return (
    <form action={action} className={styles.form}>
      <Input
        label="Username, email or School ID"
        name="identifier"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        error={state.error}
        required
        className={styles.full}
      />
      <Button type="submit" disabled={pending} className={styles.full}>
        {pending ? "Sending…" : "Email me a reset link"}
      </Button>
      <p className={styles.links}>
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </form>
  );
}
