// Usage:
//   <Input label="Pupil name" name="name" helper="As on the birth certificate" />
//   <Input label="Phone" error="Enter a Nigerian phone number" />
//   <Input label="Admission no." disabled value="WIS/2026/014" />
// Figma: Components page, Text Field 2024:24 (Default / Focus / Error / Disabled).
// An error message replaces the helper text and turns the border red.
import { useId, type InputHTMLAttributes } from "react";
import styles from "./Input.module.css";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  helper?: string;
  error?: string;
};

export function Input({ label, helper, error, id, className, ...rest }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const hint = error ?? helper;

  return (
    <div className={[styles.field, className].filter(Boolean).join(" ")}>
      <label htmlFor={inputId} className={styles.label}>
        {label}
      </label>
      <input
        id={inputId}
        className={styles.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint ? hintId : undefined}
        {...rest}
      />
      {hint && (
        <p id={hintId} className={error ? styles.error : styles.helper}>
          {hint}
        </p>
      )}
    </div>
  );
}
