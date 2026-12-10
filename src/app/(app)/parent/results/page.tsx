// /parent/results?child=&term= — a child's results (Figma A09.m3 2050:1088, A09.d2 2052:388).
// Released terms only (the class's results approved). Under the fee block (S9) the results are
// replaced by the amount owed and how to pay (brief 14.3: "not an error page").
// S16: below, the child's Edupilot Practice mock exams (view only; not part of the report card,
// so the fee block does not hide them).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { requireActor } from "@/features/auth/current-user";
import { naira } from "@/features/fees/money";
import { childMockResults } from "@/features/mock-results/service";
import { mayUsePortal } from "@/features/portal/children";
import { getChildResults } from "@/features/portal/pages";
import { BankDetails } from "@/features/portal/ui/BankDetails";
import { ChildPills } from "@/features/portal/ui/ChildPills";
import { NoChildren } from "@/features/portal/ui/NoChildren";
import styles from "@/features/portal/ui/portal.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Results · Edupilot" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

export default async function ParentResultsPage({ searchParams }: PageProps<"/parent/results">) {
  const actor = await requireActor();
  if (!mayUsePortal(actor)) redirect("/no-access");
  const params = await searchParams;
  const childId = one(params.child);
  const data = await getChildResults(actor, childId, one(params.term));
  if (childId && !data.child) notFound();
  const child = data.child;
  const pupil = data.card?.cards[0];
  const mocks = child ? await childMockResults(actor, child.id) : [];

  return (
    <div className={styles.page}>
      <div>
        <h1 className={styles.greeting}>Results</h1>
        <p className={styles.lead}>{child ? `${child.name} · ${data.term?.label ?? "No report card yet"}` : actor.schoolName}</p>
      </div>
      {!child ? (
        <NoChildren />
      ) : (
        <>
          <ChildPills items={data.children} current={child} path="/parent/results" />
          {data.terms.length > 1 && (
            <nav className={styles.pills} aria-label="Term">
              {data.terms.map((t) => (
                <Link key={t.id} href={`/parent/results?child=${child.id}&term=${t.id}`} className={`${styles.pill} ${t.id === data.term?.id ? styles.pillOn : ""}`}>
                  {t.label}
                </Link>
              ))}
            </nav>
          )}
          {data.terms.length === 0 && (
            <div className={styles.card}>
              <p className={styles.cardTitle}>No report card yet</p>
              <p className={styles.meta}>{child.firstName}&apos;s results show here once the school has approved them.</p>
            </div>
          )}
          {data.blocked && (
            <>
              <AlertBanner tone="danger" title="Results are hidden until school fees are paid">
                {naira(data.blocked.amount)} of {child.firstName}&apos;s school fees is unpaid. Once the school confirms your payment, the report card opens here.
              </AlertBanner>
              <BankDetails bank={data.blocked.bank} />
              <ButtonLink href={`/parent/fees?child=${child.id}`}>Go to fees</ButtonLink>
            </>
          )}
          {data.term && !data.blocked && !data.card && (
            <div className={styles.card}>
              <p className={styles.meta}>This report card is not available right now. Please contact the school.</p>
            </div>
          )}
          {data.card && pupil && (
            <>
              <div className={styles.tiles}>
                <div className={styles.tile}>
                  <p className={styles.tileLabel}>Total</p>
                  <p className={styles.tileValue}>{pupil.numbers.outOf > 0 ? `${pupil.numbers.totalScore} / ${pupil.numbers.outOf}` : "—"}</p>
                </div>
                <div className={styles.tile}>
                  <p className={styles.tileLabel}>Average</p>
                  <p className={styles.tileValue}>{pupil.numbers.average === null ? "—" : `${pupil.numbers.average.toFixed(1)}%`}</p>
                </div>
                <div className={styles.tile}>
                  <p className={styles.tileLabel}>Grade</p>
                  <p className={styles.tileValue}>{pupil.numbers.grade || "—"}</p>
                </div>
              </div>
              <ul className={styles.list}>
                {pupil.numbers.subjects.map((s) => {
                  const rubric = s.rubricLevel ? data.card!.rubric.find((r) => r.position === s.rubricLevel)?.label : null;
                  return (
                    <li key={s.id} className={styles.row}>
                      <div>
                        <p className={styles.rowTitle}>{s.name}</p>
                        <p className={styles.rowMeta}>
                          {rubric ?? [s.caTotal !== null ? `CA ${s.caTotal}` : null, s.exam !== null ? `Exam ${s.exam}` : null, s.total !== null ? `Total ${s.total}` : null].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      {s.grade && <StatusChip tone="success">{s.grade}</StatusChip>}
                    </li>
                  );
                })}
              </ul>
              <ButtonLink href={`/print/child-card?child=${child.id}&term=${data.term!.id}`}>Open report card</ButtonLink>
            </>
          )}
          {mocks.length > 0 && (
            <>
              <h2 className={styles.cardTitle}>Mock exams in Edupilot Practice</h2>
              <ul className={styles.list}>
                {mocks.map((m) => (
                  <li key={m.id} className={styles.row}>
                    <div>
                      <p className={styles.rowTitle}>{m.examName} {m.subject} · {m.mockTitle}</p>
                      <p className={styles.rowMeta}>
                        {[formatDay(m.satAt.toISOString().slice(0, 10)), `${m.score} of ${m.total}`, m.weakTopics.length ? `Practise: ${m.weakTopics.join(", ")}` : null, m.tabLeaves > 0 ? `Left the exam ${m.tabLeaves}×` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <StatusChip tone="brand">{m.percent}%</StatusChip>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
