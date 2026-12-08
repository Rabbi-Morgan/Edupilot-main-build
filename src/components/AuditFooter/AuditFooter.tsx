// Usage: <AuditFooter>Last changed by Grace Adeyemi · 7 Dec 2026, 14:02</AuditFooter>
// Put it under any record that has an audit trail, so staff can see who changed it last.
// Figma: Audit Footer 2024:87.
import type { ReactNode } from "react";
import { Icon } from "../Icon/Icon";
import styles from "./AuditFooter.module.css";

export function AuditFooter({ children }: { children: ReactNode }) {
  return (
    <p className={styles.footer}>
      <Icon name="clock" size={14} />
      {children}
    </p>
  );
}
