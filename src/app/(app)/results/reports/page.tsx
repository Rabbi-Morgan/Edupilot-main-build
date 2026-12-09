// /results/reports — report generation (Figma A07.13): every class with results in a term, its
// layout and whether its cards are ready (approved) or locked to a preview. No position or rank
// is shown anywhere.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { mayOpenReports } from "@/features/reports/access";
import { LAYOUT_LABEL } from "@/features/reports/layouts";
import { listReportClasses, type ReportClassRow } from "@/features/reports/list";
import { TermPicker } from "@/features/reports/ui/TermPicker";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Report cards · Edupilot" };

export default async function ReportsPage({ searchParams }: PageProps<"/results/reports">) {
  const actor = await requireActor();
  if (!mayOpenReports(actor)) redirect("/no-access");
  const { term: termParam } = await searchParams;
  let data;
  try {
    data = await listReportClasses(actor, typeof termParam === "string" && termParam ? termParam : undefined);
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Report cards" />
        <section className={styles.card}>
          <p className={styles.cardText}>{error.message}</p>
        </section>
      </div>
    );
  }
  const termQuery = `term=${data.term.id}`;
  return (
    <div className={styles.page}>
      <PageHeader title="Report cards" subtitle={`${data.term.label} · Choose a class. Layouts are set per level in Report schemes.`} />
      <div className={styles.toolbar}>
        <TermPicker terms={data.terms} current={data.term.id} />
      </div>
      <Table<ReportClassRow, "class" | "layoutLabel" | "approval" | "reports" | "action">
        caption="Classes"
        columns={[
          { key: "class", header: "Class", width: 170 },
          { key: "pupils", header: "Pupils", width: 90 },
          { key: "schemeType", header: "Scheme type" },
          { key: "layoutLabel", header: "Layout" },
          { key: "approval", header: "Approval", width: 140 },
          { key: "reports", header: "Reports", width: 100 },
          { key: "action", header: "", width: 140 },
        ]}
        rows={data.rows}
        rowKey={(r) => r.arm.id}
        render={{
          class: (r) => (
            <Link href={`/results/reports/${r.arm.id}?${termQuery}`}>
              <strong>{r.arm.label}</strong>
            </Link>
          ),
          layoutLabel: (r) => LAYOUT_LABEL[r.layout],
          approval: (r) => <StatusChip tone={r.approved ? "success" : "neutral"}>{r.approved ? "Approved" : "Not approved"}</StatusChip>,
          reports: (r) => (r.approved ? "Ready" : "Preview only"),
          action: (r) =>
            r.approved ? (
              <ButtonLink href={`/print/report-cards?arm=${r.arm.id}&${termQuery}`} variant="secondary" size="sm">
                Print class
              </ButtonLink>
            ) : (
              <Link href={`/results/reports/${r.arm.id}?${termQuery}`}>Preview</Link>
            ),
        }}
        empty="No class has results for this term yet."
      />
      <p className={styles.cardText}>
        Reports print only for approved classes. Before approval each card can be previewed. No report shows a position or rank.
      </p>
    </div>
  );
}
