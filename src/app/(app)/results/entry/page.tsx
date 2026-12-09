// /results/entry?arm=&subject= — one score sheet (Figma A07.1) or, for early years, the rubric
// sheet (A07.19). Teachers edit their own drafts; approvers can look; "Edit any score or
// comment" can change it at any time (a change in an approved class clears the approval).
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ApprovalStamp } from "@/components/ApprovalStamp/ApprovalStamp";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requireAnyPermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { getSheet } from "@/features/results/sheets";
import { SheetForm } from "@/features/results/ui/SheetForm";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Score entry · Edupilot" };

export default async function SheetPage({ searchParams }: PageProps<"/results/entry">) {
  const actor = await requireAnyPermission("scores.enter", "results.edit_any", "results.approve");
  const params = await searchParams;
  let sheet;
  try {
    sheet = await getSheet(actor, String(params.arm ?? ""), String(params.subject ?? ""));
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Score entry" />
        <section className={styles.card}>
          <p className={styles.cardText}>{error.message}</p>
        </section>
      </div>
    );
  }
  const rubricMode = sheet.rubric.length > 0;
  const editAny = can(actor, "results.edit_any");
  const back = can(actor, "results.approve") || editAny ? `/results/approval/${sheet.arm.id}` : "/results";
  return (
    <div className={styles.page}>
      <PageHeader
        title={rubricMode ? "Rubric entry" : "Score entry"}
        subtitle={`${sheet.arm.label} · ${sheet.subject} · ${sheet.term.label}`}
      >
        <Link href={back}>← Back</Link>
      </PageHeader>
      {params.saved === "draft" && <AlertBanner tone="success" title="Draft saved" />}
      {params.saved === "submitted" && <AlertBanner tone="success" title="Submitted for approval" />}
      {sheet.status === "approved" && sheet.approval && (
        <ApprovalStamp>
          Approved by {sheet.approval.by} · {sheet.approval.at}
        </ApprovalStamp>
      )}
      {sheet.status === "submitted" && !sheet.editable && (
        <AlertBanner title="Submitted">Waiting for approval. To change a mark, ask an approver to reopen the class.</AlertBanner>
      )}
      {sheet.editable && editAny && (sheet.status === "submitted" || sheet.status === "approved") && (
        <AlertBanner tone="warning" title="You are changing a submitted sheet">
          Your change is recorded in the audit log{sheet.status === "approved" ? " and clears the class approval: it must be approved again" : ""}.
        </AlertBanner>
      )}
      {sheet.editable && sheet.canSubmit && (
        <AlertBanner title={rubricMode ? "No scores for early years" : "Totals and grades are worked out for you"}>
          {rubricMode
            ? "Pick one level for each pupil and write a comment. Submit only when every pupil has both."
            : "Enter whole or half marks. Save a draft as you go; submit when every pupil has every mark."}
        </AlertBanner>
      )}
      <SheetForm
        armId={sheet.arm.id}
        subjectId={String(params.subject)}
        components={sheet.scheme.components}
        bands={sheet.scheme.bands}
        passMark={sheet.scheme.passMark}
        rubric={sheet.rubric}
        rows={sheet.rows}
        editable={sheet.editable}
        canSubmit={sheet.canSubmit}
      />
    </div>
  );
}
