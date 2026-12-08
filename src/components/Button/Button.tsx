// Usage:
//   <Button>Save</Button>                                  primary, MD (44 px, touch-friendly)
//   <Button variant="secondary" size="sm">Cancel</Button>
//   <Button variant="danger">Delete pupil</Button>         only for destructive confirmations
//   <Button variant="ghost" icon="plus">Add class</Button>
// Figma: Components page, Button 2022:212 (Primary/Secondary/Ghost/Danger × MD/SM × states).
import type { ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "../Icon/Icon";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "md" | "sm";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
};

export function Button({
  variant = "primary",
  size = "md",
  icon,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  const classes = [styles.button, styles[variant], styles[size], className]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...rest}>
      {icon && <Icon name={icon} size={size === "md" ? 20 : 16} />}
      {children}
    </button>
  );
}
