// Usage: <ButtonLink href="/pupils/new" icon="plus">Add pupil</ButtonLink>
// A link that looks like a Button (same variants and sizes), for actions that open a page.
import Link from "next/link";
import type { ComponentProps } from "react";
import { Icon, type IconName } from "../Icon/Icon";
import type { ButtonSize, ButtonVariant } from "./Button";
import styles from "./Button.module.css";

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
};

export function ButtonLink({ variant = "primary", size = "md", icon, className, children, ...rest }: ButtonLinkProps) {
  const classes = [styles.button, styles[variant], styles[size], className].filter(Boolean).join(" ");
  return (
    <Link className={classes} {...rest}>
      {icon && <Icon name={icon} size={size === "md" ? 20 : 16} />}
      {children}
    </Link>
  );
}
