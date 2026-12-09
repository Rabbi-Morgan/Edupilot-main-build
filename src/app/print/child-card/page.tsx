// /print/child-card?child=&term= — a parent's view of one report card at A4, to read, print or
// save as PDF (brief 15.1 "report cards"; same card as staff print, Figma A07.3). Only the
// parent's own child, only a released term, never under the fee block (checked again here).
// The phone layout of the card (Figma A07.m3) is later work (docs/BACKLOG.md).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { mayUsePortal } from "@/features/portal/children";
import { getChildResults } from "@/features/portal/pages";
import { PrintButton } from "@/features/reports/ui/PrintButton";
import { ReportCard } from "@/features/reports/ui/ReportCard";
import styles from "@/features/reports/ui/report-card.module.css";

export const metadata: Metadata = { title: "Report card · Edupilot" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

export default async function ChildCardPage({ searchParams }: PageProps<"/print/child-card">) {
  const actor = await requireActor();
  if (!mayUsePortal(actor)) redirect("/no-access");
  const params = await searchParams;
  const childId = one(params.child);
  const termId = one(params.term);
  if (!childId || !termId) redirect("/parent/results");
  const data = await getChildResults(actor, childId, termId);
  if (!data.child || !data.term || data.term.id !== termId) notFound();
  // Blocked or not available: the Results page explains why.
  if (!data.card || data.blocked) redirect(`/parent/results?child=${childId}&term=${termId}`);
  const card = data.card.cards[0];

  return (
    <div className={styles.canvas} data-theme={data.card.school.theme}>
      <div className={styles.toolbar}>
        <Link href={`/parent/results?child=${childId}&term=${termId}`}>← Results</Link>
        <span className={styles.toolbarTitle}>
          {card.pupil.name} · {data.term.label}
        </span>
        <PrintButton label="Print or save as PDF" />
      </div>
      <main className={styles.sheet}>
        <ReportCard data={data.card} card={card} />
      </main>
    </div>
  );
}
