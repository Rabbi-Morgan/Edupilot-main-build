// Page header shared by the School setup pages. Figma A03.1 (2039:74): "School setup"
// title, subtitle, a main action on the right, then tabs. Figma's tabs are School profile /
// Terms and sessions / Classes and subjects / Teacher assignments (built in S3). Online
// applications (S4), Grading and Notifications have no Figma frame in setup and are added
// here (docs/DESIGN-GAPS.md). On phones the tabs are chips (A03.m1), via the Tabs style.
import type { ReactNode } from "react";
import { Tabs } from "@/components/Tabs/Tabs";
import styles from "./setup.module.css";

export type SetupTab = "profile" | "terms" | "classes" | "assignments" | "admissions" | "calendar" | "attendance" | "grading" | "notifications";

const TABS: { key: SetupTab; href: string; label: string }[] = [
  { key: "profile", href: "/setup/profile", label: "School profile" },
  { key: "terms", href: "/setup/terms", label: "Terms and sessions" },
  { key: "classes", href: "/setup/classes", label: "Classes and subjects" },
  { key: "assignments", href: "/setup/assignments", label: "Teacher assignments" },
  { key: "admissions", href: "/setup/admissions", label: "Online applications" },
  { key: "calendar", href: "/setup/calendar", label: "Calendar" },
  { key: "attendance", href: "/setup/attendance", label: "Attendance" },
  { key: "grading", href: "/setup/grading", label: "Grading" },
  { key: "notifications", href: "/setup/notifications", label: "Notifications" },
];

export function SetupHeader({ current, action }: { current: SetupTab; action?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div className={styles.headerTop}>
        <div>
          <h1 className={styles.title}>School setup</h1>
          <p className={styles.subtitle}>Identity, branding and academic calendar for this school.</p>
        </div>
        {action}
      </div>
      <Tabs
        label="School setup"
        items={TABS.map((tab) => ({ href: tab.href, label: tab.label, active: tab.key === current }))}
      />
    </header>
  );
}
