// /practice/team/questions — the central question bank (Figma Q07 2082:356, phone Q07.m
// 2082:585). Every question is reviewed by an editor before it goes live to pupils.
import type { Metadata } from "next";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { BANK_PAGE, bankStats, listQuestions, type BankRow } from "@/features/practice/bank";
import { LEVELS, STATUS_LABEL } from "@/features/practice/rules";
import { requireEditor } from "@/features/practice/session";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Question bank · Edupilot Practice" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const TONE: Record<BankRow["status"], ChipTone> = { live: "success", in_review: "warning", draft: "neutral" };

export default async function QuestionBankPage({ searchParams }: PageProps<"/practice/team/questions">) {
  const user = await requireEditor();
  const params = await searchParams;
  const subject = one(params.subject);
  const status = one(params.status);
  const [stats, { rows, subjects }] = await Promise.all([bankStats(user), listQuestions(user, { subject, status })]);
  const href = (s: string, st: string) => `?${new URLSearchParams({ ...(s && { subject: s }), ...(st && { status: st }) })}`;
  const share = stats.total ? Math.round((stats.live / stats.total) * 100) : 0;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Question bank"
        subtitle="Every question is reviewed by an editor before it goes live to pupils."
        actions={
          <>
            <ButtonLink href="/practice/team/import" variant="secondary">Import</ButtonLink>
            <ButtonLink href="/practice/team/questions/new">New question</ButtonLink>
          </>
        }
      />
      <div className={styles.tiles}>
        <StatCard label="Questions" value={stats.total.toLocaleString("en-NG")} delta="All formats" deltaTone="neutral" />
        <StatCard label="Live" value={stats.live.toLocaleString("en-NG")} delta={`${share}% of the bank`} />
        <StatCard label="In review" value={stats.inReview.toLocaleString("en-NG")} delta="Waiting for an editor" deltaTone="neutral" />
        <StatCard label="Reported by pupils" value={stats.reported.toLocaleString("en-NG")} delta="Possible mistakes" deltaTone={stats.reported ? "danger" : "neutral"} />
      </div>
      <FilterChips label="Filter by subject" items={[{ href: href("", status), label: "All", active: !subject }, ...subjects.map((s) => ({ href: href(s, status), label: s, active: s === subject }))]} />
      <FilterChips
        label="Filter by status"
        items={[
          { href: href(subject, ""), label: "Any status", active: !status },
          { href: href(subject, "in_review"), label: "In review", active: status === "in_review" },
          { href: href(subject, "live"), label: "Live", active: status === "live" },
          { href: href(subject, "draft"), label: "Draft", active: status === "draft" },
          { href: href(subject, "reported"), label: "Reported", active: status === "reported" },
        ]}
      />
      <Table
        caption="Questions"
        columns={[
          { key: "stem", header: "Question" },
          { key: "subject", header: "Subject", width: 150 },
          { key: "topic", header: "Topic", width: 130 },
          { key: "level", header: "Level", width: 90 },
          { key: "format", header: "Format", width: 150 },
          { key: "status", header: "Status", width: 170 },
          { key: "action", header: "", width: 90 },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        empty="No questions match. Import a file or add a new question."
        render={{
          stem: (r) => <span className={styles.stemCell}>#{r.number} {r.stem.length > 90 ? `${r.stem.slice(0, 90)}…` : r.stem}</span>,
          level: (r) => LEVELS.find((l) => l.value === r.level)?.label ?? r.level,
          status: (r) =>
            r.reports > 0 ? (
              <StatusChip tone="danger">Reported</StatusChip>
            ) : r.duplicateOf ? (
              <StatusChip tone="warning">Possible duplicate of #{r.duplicateOf}</StatusChip>
            ) : (
              <StatusChip tone={TONE[r.status]}>{STATUS_LABEL[r.status]}</StatusChip>
            ),
          action: (r) => (
            <ButtonLink href={`/practice/team/questions/${r.id}`} variant="secondary" size="sm">
              {r.reports > 0 ? "Check" : r.status === "in_review" ? "Review" : "Edit"}
            </ButtonLink>
          ),
        }}
      />
      {rows.length === BANK_PAGE && <p className={styles.muted}>Showing the newest {BANK_PAGE}. Filter by subject or status to find others.</p>}
    </div>
  );
}
