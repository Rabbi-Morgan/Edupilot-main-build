// /practice/team/schools — schools connected to Practice (Figma Q12 2084:1232, phone Q12.m
// 2084:1406). A connected school's parents see a Practice button on each child; pausing
// hides it and stops new links. Code batches arrive with S16 (Q10).
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { schoolLinkAction } from "@/features/practice/actions";
import { listSchoolLinks, type SchoolLinkRow } from "@/features/practice/school-link";
import { requireEditor } from "@/features/practice/session";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "School link · Edupilot Practice" };

const CHIP: Record<SchoolLinkRow["status"], { tone: "success" | "warning" | "neutral"; label: string }> = {
  linked: { tone: "success", label: "Linked" },
  paused: { tone: "warning", label: "Paused" },
  not_connected: { tone: "neutral", label: "Not connected" },
};

export default async function SchoolLinkPage() {
  const user = await requireEditor();
  const rows = await listSchoolLinks(user);
  return (
    <div className={styles.page}>
      <PageHeader title="School link" subtitle="Schools connected to Edupilot Practice." />
      <AlertBanner tone="info" title="Only class and pupil names are shared">
        No fees, attendance, contacts or report cards leave the school app.
      </AlertBanner>
      <Table
        caption="Schools"
        columns={[
          { key: "name", header: "School" },
          { key: "pupils", header: "Pupils linked", width: 130, align: "right" },
          { key: "activeThisWeek", header: "Active this week", width: 150, align: "right" },
          { key: "status", header: "Status", width: 150 },
          { key: "action", header: "", width: 130 },
        ]}
        rows={rows}
        rowKey={(r) => r.schoolId}
        render={{
          status: (r) => <StatusChip tone={CHIP[r.status].tone}>{CHIP[r.status].label}</StatusChip>,
          action: (r) => (
            <form action={schoolLinkAction}>
              <input type="hidden" name="schoolId" value={r.schoolId} />
              <input type="hidden" name="open" value={r.status === "linked" ? "0" : "1"} />
              <Button type="submit" size="sm" variant={r.status === "linked" ? "secondary" : "primary"}>
                {r.status === "linked" ? "Pause link" : r.status === "paused" ? "Resume" : "Connect school"}
              </Button>
            </form>
          ),
        }}
      />
    </div>
  );
}
