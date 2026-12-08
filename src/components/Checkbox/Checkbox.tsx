// Usage:
//   <Checkbox label="Accountant" name="groupIds" value={id} defaultChecked />
//   <Checkbox label="View pupils for Director" hideLabel checked={on} onChange={...} />
// A real <input type="checkbox"> (keyboard and screen readers work), drawn as the Figma
// checkbox: 20 px, radius 6, brand fill with a white check when ticked (2110:913).
import type { InputHTMLAttributes } from "react";
import { Icon } from "../Icon/Icon";
import styles from "./Checkbox.module.css";

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: string;
  // Keeps the label for screen readers only, e.g. inside a table cell.
  hideLabel?: boolean;
};

export function Checkbox({ label, hideLabel, className, ...rest }: CheckboxProps) {
  return (
    <label className={[styles.wrapper, className].filter(Boolean).join(" ")}>
      <input type="checkbox" className={styles.input} {...rest} />
      <span className={styles.box} aria-hidden="true">
        <Icon name="check" size={14} />
      </span>
      <span className={hideLabel ? "visually-hidden" : styles.label}>{label}</span>
    </label>
  );
}
