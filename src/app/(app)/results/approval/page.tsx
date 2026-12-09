// /results/approval — every class arm's results for the open term (Figma A07.2): subjects in,
// average (no ranking), status. Approvers approve one class or every complete class at once.
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireAnyPermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { CLASS_STATUS_LABEL, listApprovals, type ApprovalRow } from "@/features/results/approval";
import { ApproveAllButton } from "@/features/results/ui/ApprovalForms";
import { CLASS_TONE } from "@/features/results/ui/status";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Results approval · Edupilot" };

export default async function ApprovalPage({ searchParams }: PageProps<"/results/approval">) {
  const actor = await requireAnyPermission("results.approve", "results.edit_any");
  const params = await searchParams;
  let data;
  try {
    data = await listApprovals(actor);
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Results approval" />
        <section className={styles.card}>
          <p className={styles.cardText}>{error.message}</p>
        </section>
      </div>
    );
  }
  const missing = data.rows.filter((r) => r.status === "missing");
  const ready = data.rows.some((r) => r.status === "ready");
  return (
    <div className={styles.page}>
      <PageHeader
        title="Results approval"
        subtitle={`${data.term.label} · Review each class before report cards are released.`}
        actions={data.canApprove && ready ? <ApproveAllButton /> : undefined}
      />
      {params.approved !== undefined && (
        <AlertBanner tone="success" title={`Approved ${params.approved} class${params.approved === "1" ? "" : "es"}`} />
      )}
      {missing.length > 0 && (
        <AlertBanner tone="warning" title={`${missing.length} class${missing.length === 1 ? " is" : "es are"} still missing scores`}>
          {missing.map((r) => `${r.arm.label} (${r.subjectsIn} of ${r.subjects})`).join(", ")} cannot be approved until every
          subject is submitted.
        </AlertBanner>
      )}
      <Table<ApprovalRow, "action" | "class" | "in">
        caption="Classes"
        columns={[
          { key: "class", header: "Class", width: 160 },
          { key: "classTeacher", header: "Class teacher" },
          { key: "in", header: "Subjects in", width: 120 },
          { key: "average", header: "Average", width: 100 },
          { key: "status", header: "Status", width: 170 },
          { key: "action", header: "", width: 110 },
        ]}
        rows={data.rows}
        rowKey={(r) => r.arm.id}
        render={{
          class: (r) => <strong>{r.arm.label}</strong>,
          in: (r) => `${r.subjectsIn} of ${r.subjects}`,
          average: (r) => r.average ?? "–",
          status: (r) => <StatusChip tone={CLASS_TONE[r.status]}>{CLASS_STATUS_LABEL[r.status]}</StatusChip>,
          action: (r) =>
            r.status === "ready" && data.canApprove ? (
              <ButtonLink href={`/results/approval/${r.arm.id}`} variant="secondary" size="sm">
                Review
              </ButtonLink>
            ) : (
              <Link href={`/results/approval/${r.arm.id}`}>View</Link>
            ),
        }}
        empty="No class has pupils with subjects yet."
      />
    </div>
  );
}
