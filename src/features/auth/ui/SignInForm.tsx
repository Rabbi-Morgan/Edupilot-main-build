"use client";
// Sign in with username, email or School ID, and a password. Layout of Figma A02.1 (2027:2);
// the password field and links follow the Practice sign-in (Figma Q01.1). DESIGN-GAPS #155.
// If the same details open accounts at two schools, the server asks which school: the fields
// stay filled in, so pressing Sign in again with a school chosen finishes it.
import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import { Icon } from "@/components/Icon/Icon";
import { Input } from "@/components/Input/Input";
import { signInAction, type FormState } from "../actions";
import styles from "./auth-forms.module.css";

// `next`: where to go after signing in at the shared address (S26).
export function SignInForm({ next }: { next?: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(signInAction, {});
  // Submitted by hand, not <form action>: React would empty the fields after each try.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => run(data));
  }
  return (
    <form onSubmit={submit} className={styles.form}>
      {next && <input type="hidden" name="next" value={next} />}
      <Input
        label="Username, email or School ID"
        name="identifier"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        helper="Parents can also use their child's School ID."
        required
        className={styles.full}
      />
      <Input label="Password" name="password" type="password" autoComplete="current-password" error={state.error} required className={styles.full} />
      {state.schools && (
        <fieldset className={styles.choice}>
          <legend>You have an account at more than one school. Which one?</legend>
          {state.schools.map((school, i) => (
            <label key={school.id}>
              <input type="radio" name="schoolId" value={school.id} defaultChecked={i === 0} /> {school.name}
            </label>
          ))}
        </fieldset>
      )}
      <Button type="submit" disabled={pending} className={styles.full}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p className={styles.links}>
        <Link href="/forgot-password">Forgot password?</Link>
      </p>
      <p className={styles.note}>
        <Icon name="lock" size={16} />
        First time? Use the invitation link in your email to set your password.
      </p>
    </form>
  );
}
