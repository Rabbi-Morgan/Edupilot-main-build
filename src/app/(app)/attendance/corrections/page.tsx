// /attendance/corrections — every changed mark with its reason (Figma A06.10 / A06.m10).
// Administration, Management and Administrator ("Correct attendance").
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { listCorrections } from "@/features/attendance/corrections";
import { markLabel, markTone } from "@/features/attendance/marks";
import { requirePermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Attendance corrections · Edupilot" };

export default async function CorrectionsPage({ searchParams }: PageProps<"/attendance/corrections">) {
  const actor = await requirePermission("attendance.correct");
  const { saved } = await searchParams;
  const rows = await listCorrections(actor);
  return (
    <div className={styles.page}>
      <PageHeader
        title="Attendance corrections"
        subtitle="Change a recorded mark. A reason is required and the change is audited."
        actions={<ButtonLink href="/attendance/corrections/new">New correction</ButtonLink>}
      />
      {saved && <AlertBanner tone="success" title="Correction saved" />}
      <AlertBanner tone="warning" title="Every correction is recorded">
        The audit log keeps who changed the mark, when, the old value and the reason.
      </AlertBanner>
      <Table
        caption="Attendance corrections"
        columns={[
          { key: "pupil", header: "Pupil" },
          { key: "className", header: "Class" },
          { key: "day", header: "Date", width: 120 },
          { key: "was", header: "Was" },
          { key: "now", header: "Now" },
          { key: "reason", header: "Reason" },
          { key: "changedBy", header: "Changed by" },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        render={{
          day: (r) => formatDay(r.day),
          was: (r) => <StatusChip tone={markTone(r.was)}>{markLabel(r.was)}</StatusChip>,
          now: (r) => <StatusChip tone={markTone(r.now)}>{markLabel(r.now)}</StatusChip>,
        }}
        empty="No corrections yet."
      />
    </div>
  );
}
