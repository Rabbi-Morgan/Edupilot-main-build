// /results — Score entry: the sheets this person may fill in for the open term (Figma A07.8).
// "Only your assignments are listed." A class teacher also gets a Class comment row per arm.
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireAnyPermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { SHEET_STATUS_LABEL, listMySheets, type SheetStatus } from "@/features/results/sheets";
import { SHEET_TONE } from "@/features/results/ui/status";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Score entry · Edupilot" };

type Row = { id: string; armLabel: string; subjectName: string; pupils: string; components: string; status: SheetStatus | null; href: string };

export default async function ScoreEntryPage() {
  const actor = await requireAnyPermission("scores.enter", "results.edit_any", "results.approve");
  let data;
  try {
    data = await listMySheets(actor);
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
  const rows: Row[] = [
    ...data.sheets.map((s) => ({
      id: `${s.armId}:${s.subjectId}`,
      armLabel: s.armLabel,
      subjectName: s.subjectName,
      pupils: String(s.pupils),
      components: s.components,
      status: s.status,
      href: `/results/entry?arm=${s.armId}&subject=${s.subjectId}`,
    })),
    ...data.classCommentArms.map((a) => ({
      id: `comment:${a.id}`,
      armLabel: a.label,
      subjectName: "Class comment",
      pupils: "",
      components: "Written after scores",
      status: null,
      href: `/results/class-comment?arm=${a.id}`,
    })),
  ];
  const seesApproval = can(actor, "results.approve") || can(actor, "results.edit_any");
  return (
    <div className={styles.page}>
      <PageHeader
        title="Score entry"
        subtitle={`${data.term.label} · Only your assignments are listed.`}
        actions={seesApproval ? <ButtonLink href="/results/approval" variant="secondary">Approval</ButtonLink> : undefined}
      />
      <Table<Row, "action">
        caption="Your score sheets"
        columns={[
          { key: "armLabel", header: "Class", width: 160 },
          { key: "subjectName", header: "Subject" },
          { key: "pupils", header: "Pupils", width: 90 },
          { key: "components", header: "Components", width: 200 },
          { key: "status", header: "Status", width: 140 },
          { key: "action", header: "", width: 140 },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        render={{
          status: (r) => (r.status ? <StatusChip tone={SHEET_TONE[r.status]}>{SHEET_STATUS_LABEL[r.status]}</StatusChip> : ""),
          action: (r) =>
            r.status === null ? (
              <Link href={r.href}>Open</Link>
            ) : r.status === "draft" || r.status === "not_started" ? (
              <ButtonLink href={r.href} size="sm">
                Enter scores
              </ButtonLink>
            ) : (
              <Link href={r.href}>View</Link>
            ),
        }}
        empty={
          seesApproval
            ? "You have no teaching assignments. Open Approval to see every class."
            : "You have no classes or subjects yet. An Administrator assigns them in School setup → Teacher assignments."
        }
      />
      <p className={styles.muted}>Nothing is approved until you submit. A submitted sheet is locked until an approver reopens the class.</p>
    </div>
  );
}
