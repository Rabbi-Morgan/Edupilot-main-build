// Usage:
//   <AlertBanner tone="warning" title="3 classes have no attendance yet">
//     Registers close at 10:00.
//   </AlertBanner>
// Tones: info, success, warning, danger. Danger and warning are announced to screen readers.
// Figma: Alert Banner 2024:78.
import type { ReactNode } from "react";
import { Icon, type IconName } from "../Icon/Icon";
import styles from "./AlertBanner.module.css";

export type AlertTone = "info" | "success" | "warning" | "danger";

const ICONS: Record<AlertTone, IconName> = {
  info: "shield",
  success: "check",
  warning: "alert",
  danger: "alert",
};

type AlertBannerProps = {
  tone?: AlertTone;
  title: string;
  children?: ReactNode;
};

export function AlertBanner({ tone = "info", title, children }: AlertBannerProps) {
  const urgent = tone === "warning" || tone === "danger";
  return (
    <div className={`${styles.banner} ${styles[tone]}`} role={urgent ? "alert" : "status"}>
      <Icon name={ICONS[tone]} size={20} />
      <div className={styles.text}>
        <p className={styles.title}>{title}</p>
        {children && <div className={styles.body}>{children}</div>}
      </div>
    </div>
  );
}
