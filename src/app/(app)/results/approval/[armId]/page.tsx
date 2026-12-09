// /results/approval/[armId] — one class arm's results (Figma A07.12): each subject's status and
// average, Approve, Reopen with a reason, and the approval history.
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ApprovalStamp } from "@/components/ApprovalStamp/ApprovalStamp";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireAnyPermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { CLASS_STATUS_LABEL, getClassResults } from "@/features/results/approval";
import { ApproveClassButton, ReopenForm } from "@/features/results/ui/ApprovalForms";
import own from "@/features/results/ui/results.module.css";
import { CLASS_TONE, HISTORY_LABEL, HISTORY_TONE } from "@/features/results/ui/status";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Class results · Edupilot" };

export default async function ClassResultsPage({ params, searchParams }: PageProps<"/results/approval/[armId]">) {
  const actor = await requireAnyPermission("results.approve", "results.edit_any");
  const { armId } = await params;
  const query = await searchParams;
  let data;
  try {
    data = await getClassResults(actor, armId);
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Class results" />
        <section className={styles.card}>
          <p className={styles.cardText}>{error.message}</p>
        </section>
      </div>
    );
  }
  type Subject = (typeof data.subjects)[number];
  type History = (typeof data.history)[number];
  const anySubmitted = data.subjects.some((s) => s.submitted);
  return (
    <div className={styles.page}>
      <PageHeader
        title={`${data.arm.label} approval`}
        subtitle={`${data.subjects.map((s) => s.name).join(", ") || "No subjects"} · ${data.term.label}`}
        actions={
          <>
            <ButtonLink href={`/results/approval/${armId}/head-comments`} variant="secondary">
              Head of School comment
            </ButtonLink>
            {data.canApprove && data.status === "ready" && <ApproveClassButton armId={armId} />}
          </>
        }
      >
        <Link href="/results/approval">← Results approval</Link>
      </PageHeader>
      {query.saved === "approved" && <AlertBanner tone="success" title="Class approved" />}
      {query.saved === "reopened" && <AlertBanner tone="success" title="Class reopened. Every subject is back with its teacher." />}
      <div>
        <StatusChip tone={CLASS_TONE[data.status]}>{CLASS_STATUS_LABEL[data.status]}</StatusChip>
      </div>
      {data.approval && (
        <ApprovalStamp>
          Approved by {data.approval.by} · {data.approval.at}
        </ApprovalStamp>
      )}
      <Table<Subject, "state" | "action">
        caption="Subjects"
        columns={[
          { key: "name", header: "Subject" },
          { key: "teacher", header: "Teacher", width: 200 },
          { key: "state", header: "Submitted", width: 260 },
          { key: "average", header: "Average", width: 100 },
          { key: "action", header: "", width: 80 },
        ]}
        rows={data.subjects}
        rowKey={(s) => s.id}
        render={{
          teacher: (s) => s.teacher || "Not assigned",
          state: (s) => (s.submitted ? `${s.submittedBy} · ${s.submittedAt}` : <StatusChip tone="warning">Not yet</StatusChip>),
          average: (s) => s.average ?? "–",
          action: (s) => <Link href={`/results/entry?arm=${armId}&subject=${s.id}`}>View</Link>,
        }}
        empty="No pupils in this class take a subject."
      />
      {data.canApprove && (data.approval || anySubmitted) && (
        <>
          <AlertBanner tone="warning" title="Reopening needs a reason">
            Reopening sends every subject of the class back to its teacher. Editing after approval clears the approval.
          </AlertBanner>
          <ReopenForm armId={armId} />
        </>
      )}
      <h2 className={own.sectionTitle}>Approval history</h2>
      <Table<History, "state">
        caption="Approval history"
        columns={[
          { key: "state", header: "State", width: 130 },
          { key: "detail", header: "Detail" },
          { key: "by", header: "By", width: 200 },
          { key: "at", header: "When", width: 170 },
        ]}
        rows={data.history}
        rowKey={(h) => `${h.action}-${h.at}-${h.detail}`}
        render={{ state: (h) => <StatusChip tone={HISTORY_TONE[h.action]}>{HISTORY_LABEL[h.action]}</StatusChip> }}
        empty="Nothing submitted yet."
      />
    </div>
  );
}
