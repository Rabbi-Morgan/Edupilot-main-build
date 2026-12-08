// /setup/assignments — Figma A03.4 Teacher assignments (desktop 2039:748, mobile 2049:962).
// Class teacher per arm, and one teacher per subject per arm. Needs "Manage school setup".
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { lastChange } from "@/features/setup/last-change";
import { LastChange } from "@/features/setup/ui/LastChange";
import { SetupHeader } from "@/features/setup/ui/SetupHeader";
import styles from "@/features/setup/ui/setup.module.css";
import { getAssignments } from "@/features/staff/assignments";
import { AssignmentsBoard } from "@/features/staff/ui/AssignmentsBoard";

export const metadata: Metadata = { title: "Teacher assignments · Edupilot" };

export default async function AssignmentsPage() {
  const actor = await requirePermission("school.manage");
  const [data, change] = await Promise.all([getAssignments(actor), lastChange(actor, ["staff"])]);
  return (
    <div className={styles.page}>
      <SetupHeader current="assignments" />
      <AssignmentsBoard {...data} />
      <LastChange change={change} />
    </div>
  );
}
