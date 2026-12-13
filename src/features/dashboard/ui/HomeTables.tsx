// The tables on the home dashboards (Figma A01 Home: Administrator, Officer, Accountant, Class
// Teacher, Subject Teacher). Each shows a heading above a shared Table.
import Link from "next/link";
import type { ReactNode } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { nairaShort } from "@/features/fees/money";
import type { ClaimLine, QueueRow } from "../home";
import type { LevelRevenue } from "../money";
import type { AbsenteeRow } from "../school-day";
import type { CommentProgress, TaskRow } from "../teaching";
import styles from "./home.module.css";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function AbsenteesTable({
  title,
  rows,
  showClass = true,
  total = rows.length,
}: {
  title: string;
  rows: AbsenteeRow[];
  showClass?: boolean;
  // Everyone absent, when rows is only the first few.
  total?: number;
}) {
  return (
    <Section id="absentees-title" title={title}>
      <Table
        caption={title}
        columns={[
          { key: "name", header: "Pupil" },
          ...(showClass ? [{ key: "className" as const, header: "Class", width: 160 }] : []),
          { key: "mark", header: "Mark", width: 150 },
          { key: "notice", header: "Caring message", width: 170 },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        render={{
          name: (r) => <strong>{r.name}</strong>,
          mark: (r) => <StatusChip tone={r.state === "absent" ? "danger" : "warning"}>{r.mark}</StatusChip>,
          notice: (r) => <StatusChip tone={r.notice.tone}>{r.notice.label}</StatusChip>,
        }}
        empty="No one is absent today."
      />
      {total > rows.length && (
        <Link href="/attendance/absentees" className={styles.moreLink}>
          See all {total} absentees
        </Link>
      )}
    </Section>
  );
}

export function QueueTable({ rows }: { rows: QueueRow[] }) {
  return (
    <Section id="queue-title" title="Approval queue">
      <Table
        caption="Approval queue"
        columns={[
          { key: "item", header: "Item" },
          { key: "by", header: "Submitted by", width: 200 },
          { key: "chip", header: "Status", width: 190 },
          { key: "href", header: "", width: 80 },
        ]}
        rows={rows}
        rowKey={(r) => r.key}
        render={{
          item: (r) => <strong>{r.item}</strong>,
          chip: (r) => <StatusChip tone={r.chip.tone}>{r.chip.label}</StatusChip>,
          href: (r) => (
            <Link className={styles.link} href={r.href}>
              View
            </Link>
          ),
        }}
        empty="Nothing is waiting for approval."
      />
    </Section>
  );
}

export function ClaimsTable({ rows, canConfirm }: { rows: ClaimLine[]; canConfirm: boolean }) {
  return (
    <Section id="claims-title" title="Payments awaiting confirmation">
      {!canConfirm && (
        <AlertBanner tone="info" title="You can see these, not confirm them">
          Only the Accountant and the Director confirm payments.
        </AlertBanner>
      )}
      <Table
        caption="Payments awaiting confirmation"
        columns={[
          { key: "pupil", header: "Pupil" },
          { key: "className", header: "Class", width: 150 },
          { key: "reference", header: "Bank reference", width: 170 },
          { key: "amount", header: "Amount", width: 140 },
          { key: "href", header: "", width: 120 },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        render={{
          pupil: (r) => <strong>{r.pupil}</strong>,
          amount: (r) => <strong>{r.amount}</strong>,
          href: (r) =>
            canConfirm ? (
              <ButtonLink href={r.href} variant="secondary" size="sm">
                Confirm
              </ButtonLink>
            ) : (
              <Link className={styles.link} href={r.href}>
                View
              </Link>
            ),
        }}
        empty="No payments are waiting."
      />
    </Section>
  );
}

export function RevenueTable({ rows, termLabel }: { rows: LevelRevenue[]; termLabel: string }) {
  return (
    <Section id="revenue-title" title={`Term revenue · ${termLabel}`}>
      <Table
        caption="Term revenue"
        columns={[
          { key: "label", header: "Class group" },
          { key: "billed", header: "Billed", width: 150 },
          { key: "collected", header: "Collected", width: 150 },
          { key: "outstanding", header: "Outstanding", width: 150 },
        ]}
        rows={rows}
        rowKey={(r) => r.level}
        render={{
          label: (r) => <strong>{r.label}</strong>,
          billed: (r) => nairaShort(r.billed),
          collected: (r) => nairaShort(r.collected),
          outstanding: (r) => nairaShort(r.outstanding),
        }}
        empty="No invoices this term yet."
      />
    </Section>
  );
}

export function TasksTable({ rows }: { rows: TaskRow[] }) {
  return (
    <Section id="tasks-title" title="My classes today">
      <Table
        caption="My classes today"
        columns={[
          { key: "className", header: "Class", width: 150 },
          { key: "subject", header: "Subject", width: 180 },
          { key: "nextStep", header: "Next step" },
          { key: "status", header: "Status", width: 150 },
          { key: "action", header: "", width: 150 },
        ]}
        rows={rows}
        rowKey={(r) => r.key}
        render={{
          className: (r) => <strong>{r.className}</strong>,
          status: (r) => <StatusChip tone={r.status.tone}>{r.status.label}</StatusChip>,
          action: (r) =>
            r.action ? (
              <ButtonLink href={r.action.href} variant={r.action.primary ? "primary" : "secondary"} size="sm">
                {r.action.label}
              </ButtonLink>
            ) : null,
        }}
        empty="Nothing to do today: every register is confirmed and every sheet is in."
      />
    </Section>
  );
}

export function CommentsTable({ rows }: { rows: CommentProgress[] }) {
  return (
    <Section id="comments-title" title="Subject comments">
      <Table
        caption="Subject comments"
        columns={[
          { key: "armLabel", header: "Class", width: 150 },
          { key: "subjectName", header: "Subject", width: 180 },
          { key: "written", header: "Status", width: 170 },
          { key: "pupils", header: "Note" },
          { key: "subjectId", header: "", width: 80 },
        ]}
        rows={rows}
        rowKey={(r) => `${r.armId}:${r.subjectId}`}
        render={{
          armLabel: (r) => <strong>{r.armLabel}</strong>,
          written: (r) =>
            r.pupils > 0 && r.written >= r.pupils ? (
              <StatusChip tone="success">Done</StatusChip>
            ) : r.written ? (
              <StatusChip tone="info">{`${r.written} of ${r.pupils}`}</StatusChip>
            ) : (
              <StatusChip tone="neutral">Not started</StatusChip>
            ),
          pupils: () => "Comments are written in the comment column of score entry",
          subjectId: (r) => (
            <Link className={styles.link} href={`/results/entry?arm=${r.armId}&subject=${r.subjectId}`}>
              Open
            </Link>
          ),
        }}
        empty="No subjects assigned this term."
      />
    </Section>
  );
}
