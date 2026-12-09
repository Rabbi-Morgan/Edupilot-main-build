// /results/reports/[armId] — one class's report cards: every pupil with a link to their card
// (a preview until the class is approved) and "Print class" once approved.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { mayOpenReports } from "@/features/reports/access";
import { getClassCards, type PupilCard } from "@/features/reports/cards";
import { formatDays } from "@/features/reports/card-calc";
import { LAYOUT_LABEL } from "@/features/reports/layouts";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Class report cards · Edupilot" };

export default async function ClassReportsPage({ params, searchParams }: PageProps<"/results/reports/[armId]">) {
  const actor = await requireActor();
  if (!mayOpenReports(actor)) redirect("/no-access");
  const { armId } = await params;
  const { term } = await searchParams;
  let data;
  try {
    data = await getClassCards(actor, { armId, termId: typeof term === "string" && term ? term : undefined });
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/no-access");
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Report cards">
          <Link href="/results/reports">← Report cards</Link>
        </PageHeader>
        <section className={styles.card}>
          <p className={styles.cardText}>{error.message}</p>
        </section>
      </div>
    );
  }
  const query = `arm=${data.arm.id}&term=${data.term.id}`;
  const scored = data.layout !== "early_years";
  return (
    <div className={styles.page}>
      <PageHeader
        title={`${data.arm.label} report cards`}
        subtitle={`${data.term.label} · ${LAYOUT_LABEL[data.layout]} layout · ${data.cards.length} pupil${data.cards.length === 1 ? "" : "s"}`}
        actions={
          data.approval ? (
            <ButtonLink href={`/print/report-cards?${query}`}>Print class</ButtonLink>
          ) : undefined
        }
      >
        <Link href={`/results/reports?term=${data.term.id}`}>← Report cards</Link>
      </PageHeader>
      {data.approval ? (
        <AlertBanner tone="success" title={`Approved by ${data.approval.by} · ${data.approval.on}`}>
          Print the class, or open a pupil&apos;s card to print it alone.
        </AlertBanner>
      ) : (
        <AlertBanner tone="warning" title="Preview only: these results are not approved yet">
          Each card shows &quot;Preview&quot;. The class prints once an approver approves its results.
        </AlertBanner>
      )}
      {data.cards.some((c) => c.feeBlocked) && (
        <AlertBanner tone="info" title="Fee block">
          Pupils marked “Fee block” have unpaid school fees past the block date. Staff still see and print their cards; parents will not see
          them until the fees are paid and confirmed.
        </AlertBanner>
      )}
      <Table<PupilCard, "name" | "days" | "average" | "grade" | "action">
        caption="Pupils"
        columns={[
          { key: "name", header: "Pupil" },
          { key: "days", header: "Days present", width: 140 },
          ...(scored
            ? [
                { key: "average" as const, header: "Average", width: 110 },
                { key: "grade" as const, header: "Grade", width: 90 },
              ]
            : []),
          { key: "action", header: "", width: 120 },
        ]}
        rows={data.cards}
        rowKey={(c) => c.pupil.id}
        render={{
          name: (c) => (
            <span>
              <strong>{c.pupil.name}</strong>
              {c.feeBlocked && (
                <>
                  {" "}
                  <StatusChip tone="warning">Fee block</StatusChip>
                </>
              )}
            </span>
          ),
          days: (c) => `${formatDays(c.attendance.present)} of ${c.attendance.openDays}`,
          average: (c) => (c.numbers.average === null ? "–" : `${c.numbers.average}%`),
          grade: (c) => c.numbers.grade || "–",
          action: (c) => <Link href={`/print/report-cards?${query}&pupil=${c.pupil.id}`}>{data.approval ? "Open card" : "Preview"}</Link>,
        }}
        empty="No pupil has results in this class for the term."
      />
    </div>
  );
}
