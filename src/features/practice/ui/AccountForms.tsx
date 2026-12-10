"use client";
// Practice sign-in, create account, forgot and reset forms (Figma Q01.1 2078:108,
// Q01.m1 2078:152, Q01.m2 2078:174). Email and password (owner's choice, S15).
import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { forgotAction, resetAction, signInAction, signUpAction } from "../actions";
import { MIN_PASSWORD } from "../limits";

function Message({ state }: { state: FormState }) {
  if (state.error) return <p className={styles.error} role="alert">{state.error}</p>;
  if (state.message) return <p role="status">{state.message}</p>;
  return null;
}

export function PracticeSignInForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signInAction, {});
  return (
    <form action={action} className={styles.form}>
      <Input label="Email" name="email" type="email" autoComplete="email" placeholder="amina.yusuf@example.com" required className={styles.full} />
      <Input label="Password" name="password" type="password" autoComplete="current-password" required className={styles.full} />
      <p className={styles.note}>
        <Link href="/practice/forgot" className={styles.link}>Forgot it? Reset by email.</Link>
      </p>
      <Message state={state} />
      <Button type="submit" disabled={pending} className={styles.full}>{pending ? "Signing in…" : "Sign in"}</Button>
    </form>
  );
}

export function PracticeSignUpForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signUpAction, {});
  return (
    <form action={action} className={styles.form}>
      <Input label="Full name" name="fullName" autoComplete="name" required className={styles.full} />
      <Input label="Email" name="email" type="email" autoComplete="email" required className={styles.full} />
      <Input
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD}
        helper={`At least ${MIN_PASSWORD} characters.`}
        required
        className={styles.full}
      />
      <Message state={state} />
      <Button type="submit" disabled={pending} className={styles.full}>{pending ? "Creating…" : "Create free account"}</Button>
    </form>
  );
}

export function PracticeForgotForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(forgotAction, {});
  return (
    <form action={action} className={styles.form}>
      <Input label="Email" name="email" type="email" autoComplete="email" required className={styles.full} />
      <Message state={state} />
      <Button type="submit" disabled={pending} className={styles.full}>{pending ? "Sending…" : "Send reset link"}</Button>
    </form>
  );
}

export function PracticeResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resetAction, {});
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="token" value={token} />
      <Input
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD}
        helper={`At least ${MIN_PASSWORD} characters.`}
        required
        className={styles.full}
      />
      <Message state={state} />
      <Button type="submit" disabled={pending} className={styles.full}>{pending ? "Saving…" : "Save and sign in"}</Button>
    </form>
  );
}
