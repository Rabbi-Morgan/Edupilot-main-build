"use client";
// Platform Console sign-in and "choose your password" forms. Same look as the school and
// Practice sign-in pages (Figma A02, Q01.1): the console has no sign-in frame (DESIGN-GAPS).
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { MIN_PASSWORD } from "@/features/auth/password-rules";
import styles from "@/features/auth/ui/auth-forms.module.css";
import {
  consoleSecondStepAction,
  consoleSetPasswordAction,
  consoleSetupTwoStepAction,
  consoleSignInAction,
  type ConsoleFormState,
  type TwoStepSetupState,
} from "../actions";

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

// Every sign-in after the first: the code from the authenticator app, or a recovery code.
export function ConsoleSecondStepForm() {
  const [state, action, pending] = useActionState<ConsoleFormState, FormData>(consoleSecondStepAction, {});
  return (
    <form action={action} className={styles.form}>
      <Input
        label="Code from your authenticator app"
        name="code"
        autoComplete="one-time-code"
        inputMode="text"
        helper="6 digits. Lost your phone? Type one of your recovery codes instead."
        required
        autoFocus
        className={styles.full}
      />
      <Message state={state} />
      <Button type="submit" disabled={pending} className={styles.full}>{pending ? "Checking…" : "Continue"}</Button>
    </form>
  );
}

// First time: scan the QR code, type the code it shows; the recovery codes are shown once.
export function ConsoleTwoStepSetupForm({ qrDataUrl, secret }: { qrDataUrl: string; secret: string }) {
  const [state, action, pending] = useActionState<TwoStepSetupState, FormData>(consoleSetupTwoStepAction, {});
  if (state.recoveryCodes) {
    return (
      <div className={styles.form}>
        <p className={styles.lead}>
          Two-step sign-in is on. Keep these recovery codes somewhere safe, away from your phone. Each one works once, if your phone is lost.
          They are not shown again.
        </p>
        <pre className={styles.full} aria-label="Recovery codes">{state.recoveryCodes.join("\n")}</pre>
        <Link href="/console/schools" className={styles.buttonLink}>
          I have saved them. Open the console
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className={styles.form}>
      <p className={styles.lead}>
        Open an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password) and scan this code. Then type the 6-digit code it
        shows.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data URL made on the server */}
      <img src={qrDataUrl} width={200} height={200} alt="QR code for your authenticator app" />
      <p className={styles.lead}>Cannot scan? Type this key in the app: {secret}</p>
      <Input label="6-digit code" name="code" autoComplete="one-time-code" inputMode="numeric" required className={styles.full} />
      <Message state={state} />
      <Button type="submit" disabled={pending} className={styles.full}>{pending ? "Checking…" : "Turn on two-step sign-in"}</Button>
    </form>
  );
}
