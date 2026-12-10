// /promotion/history — past promotions (A10 sidebar "History"; no Figma frame, DESIGN-GAPS):
// per class how many moved up, repeated or graduated, and the repeating pupils with the reason.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { promotionHistory } from "@/features/promotion/history";
import styles from "@/features/promotion/ui/promotion.module.css";
import peopleStyles from "@/features/pupils/ui/people.module.css";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Promotion history · Edupilot" };

export default async function PromotionHistoryPage() {
  const actor = await requireActor();
  if (!can(actor, "promotion.view")) notFound();
  const runs = await promotionHistory(actor);

  return (
    <div className={peopleStyles.page}>
      <PageHeader title="Promotion history" subtitle="Every promotion that was applied. Results stay with the class each pupil was in." />
      {runs.length === 0 && (
        <AlertBanner tone="info" title="No promotion applied yet">
          Applied promotions show here.
        </AlertBanner>
      )}
      {runs.map((run) => (
        <section key={run.id} className={peopleStyles.card}>
          <h2 className={peopleStyles.cardTitle}>
            {run.from} to {run.to}{" "}
            <StatusChip tone={run.status === "locked" ? "neutral" : "success"}>{run.status === "locked" ? "Locked" : "Applied"}</StatusChip>
          </h2>
          <p className={styles.note}>
            Applied {formatDateTime(run.appliedAt)}
            {run.appliedBy ? ` by ${run.appliedBy}` : ""} · {run.graduated} graduated
          </p>
          <Table
            caption={`${run.from} classes`}
            columns={[
              { key: "name", header: "Class" },
              { key: "pupils", header: "Pupils" },
              { key: "promoted", header: "Moved up" },
              { key: "repeated", header: "Repeated" },
              { key: "graduated", header: "Graduated" },
              { key: "movedTo", header: "Moved to" },
            ]}
            rows={run.classes}
            rowKey={(c) => c.name}
          />
          {run.repeated.length > 0 && (
            <Table
              caption="Pupils repeating"
              columns={[
                { key: "name", header: "Pupil" },
                { key: "className", header: "Class" },
                { key: "reason", header: "Reason" },
              ]}
              rows={run.repeated}
              rowKey={(r) => r.name + r.className}
              render={{ reason: (r) => r.reason || "Suggested by the pass mark" }}
            />
          )}
        </section>
      ))}
    </div>
  );
}
