// Page header shared by the Users and access pages. Figma A04.1 (2040:74):
// "Users, permissions and audit" title, subtitle, a main action on the right, then tabs.
// Groups is not a tab in Figma; it is added because the plan asks for a page listing
// every person in every group (logged in docs/DESIGN-GAPS.md).
import type { ReactNode } from "react";
import { Tabs } from "@/components/Tabs/Tabs";
import { can, type Actor } from "@/features/permissions/actor";
import styles from "./access.module.css";

export type AccessTab = "users" | "groups" | "permissions" | "audit";

export function AccessHeader({
  actor,
  current,
  action,
}: {
  actor: Actor;
  current: AccessTab;
  action?: ReactNode;
}) {
  const tabs = [
    { key: "users", href: "/access/users", label: "Users" },
    { key: "groups", href: "/access/groups", label: "Groups" },
    { key: "permissions", href: "/access/permissions", label: "Permissions" },
    ...(can(actor, "audit.view") ? [{ key: "audit", href: "/access/audit", label: "Audit log" }] : []),
  ];

  return (
    <header className={styles.header}>
      <div className={styles.headerTop}>
        <div>
          <h1 className={styles.title}>Users, permissions and audit</h1>
          <p className={styles.subtitle}>Who can sign in, what they can do, and what they did.</p>
        </div>
        {action}
      </div>
      <Tabs
        label="Users and access"
        items={tabs.map((tab) => ({ href: tab.href, label: tab.label, active: tab.key === current }))}
      />
    </header>
  );
}
