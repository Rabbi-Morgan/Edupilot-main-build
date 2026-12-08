"use client";
// Figma A02.2 (2027:50): six digit boxes, "Verify and sign in", resend with a countdown.
// The six boxes feed one hidden "code" field. Typing moves to the next box; pasting a
// whole code fills them all.
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button/Button";
import { resendCodeAction, verifyCodeAction, type FormState } from "../actions";
import styles from "./auth-forms.module.css";

const RESEND_AFTER_SECONDS = 60;

export function CodeForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(verifyCodeAction, {});
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [wait, setWait] = useState(RESEND_AFTER_SECONDS);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  function fill(start: number, text: string) {
    const clean = text.replace(/\D/g, "").slice(0, 6 - start).split("");
    if (clean.length === 0) {
      setDigits((d) => d.map((v, i) => (i === start ? "" : v)));
      return;
    }
    setDigits((d) => d.map((v, i) => (i >= start && i < start + clean.length ? clean[i - start] : v)));
    boxes.current[Math.min(start + clean.length, 5)]?.focus();
  }

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="code" value={digits.join("")} />
      <div className={styles.digits} role="group" aria-label="6-digit code">
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              boxes.current[i] = el;
            }}
            className={styles.digit}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${i + 1}`}
            aria-invalid={state.error ? true : undefined}
            maxLength={6}
            value={digit}
            autoFocus={i === 0}
            onChange={(e) => fill(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digit && i > 0) boxes.current[i - 1]?.focus();
            }}
          />
        ))}
      </div>
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending || digits.join("").length < 6} className={styles.full}>
        {pending ? "Checking…" : "Verify and sign in"}
      </Button>
      <p className={styles.resend}>
        Did not get it?{" "}
        <button
          type="button"
          className={styles.link}
          disabled={wait > 0}
          onClick={async () => {
            await resendCodeAction();
            setWait(RESEND_AFTER_SECONDS);
          }}
        >
          {wait > 0 ? `Resend in 0:${String(wait).padStart(2, "0")}` : "Resend"}
        </button>
      </p>
    </form>
  );
}
