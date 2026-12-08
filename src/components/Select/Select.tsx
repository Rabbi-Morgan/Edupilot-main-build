// Usage:
//   <Select label="Class" name="class" options={[{ value: "p3a", label: "Primary 3A" }]} />
//   <Select label="Term" placeholder="Choose a term" options={terms} error="Pick a term" />
// Figma has no Select component (logged in docs/DESIGN-GAPS.md). It reuses the Text Field
// look (2024:24) with the chevronD icon, and wraps the native <select> so it works with
// keyboards, screen readers and phone pickers for free.
import { useId, type SelectHTMLAttributes } from "react";
import { Icon } from "../Icon/Icon";
import styles from "./Select.module.css";

export type SelectOption = { value: string; label: string };

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: SelectOption[];
  placeholder?: string;
  helper?: string;
  error?: string;
};

export function Select({
  label,
  options,
  placeholder,
  helper,
  error,
  id,
  className,
  defaultValue,
  ...rest
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const hintId = `${selectId}-hint`;
  const hint = error ?? helper;

  return (
    <div className={[styles.field, className].filter(Boolean).join(" ")}>
      <label htmlFor={selectId} className={styles.label}>
        {label}
      </label>
      <div className={styles.control}>
        <select
          id={selectId}
          className={styles.select}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint ? hintId : undefined}
          defaultValue={defaultValue ?? (placeholder && rest.value === undefined ? "" : undefined)}
          {...rest}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="chevronD" size={18} className={styles.chevron} />
      </div>
      {hint && (
        <p id={hintId} className={error ? styles.error : styles.helper}>
          {hint}
        </p>
      )}
    </div>
  );
}
