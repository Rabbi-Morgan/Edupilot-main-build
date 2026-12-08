// Usage: <ApprovalStamp>Approved by Mrs Okafor · 7 Dec, 09:14</ApprovalStamp>
// Shows who approved something (results, payments). The plan requires single-stage
// approval that always names the approver, so pass the name and time in the text.
// Figma: Approval Stamp 2024:82.
import type { ReactNode } from "react";
import { Icon } from "../Icon/Icon";
import styles from "./ApprovalStamp.module.css";

export function ApprovalStamp({ children }: { children: ReactNode }) {
  return (
    <span className={styles.stamp}>
      <Icon name="check" size={16} />
      {children}
    </span>
  );
}
