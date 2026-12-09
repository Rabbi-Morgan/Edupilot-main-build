// /print/report-cards?arm=&term=&pupil= — report cards at A4 size, outside the menu layout so
// they print cleanly (Figma A07.3, A07.3b, A07.3c, A07.18). One pupil, or the whole class with
// one card per page. "Print or save as PDF" opens the browser's print dialog (owner's choice:
// print pages, no PDF library).
// A whole class prints only once its results are approved; a single card can be previewed
// before that, marked "Preview".
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { mayOpenReports } from "@/features/reports/access";
import { getClassCards } from "@/features/reports/cards";
import { PrintButton } from "@/features/reports/ui/PrintButton";
import { ReportCard } from "@/features/reports/ui/ReportCard";
import styles from "@/features/reports/ui/report-card.module.css";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Report cards · Edupilot" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

export default async function PrintReportCardsPage({ searchParams }: PageProps<"/print/report-cards">) {
  const actor = await requireActor();
  if (!mayOpenReports(actor)) redirect("/no-access");
  const params = await searchParams;
  const armId = one(params.arm);
  const termId = one(params.term);
  const pupilId = one(params.pupil);
  if (!armId) redirect("/results/reports");

  let data;
  try {
    data = await getClassCards(actor, { armId, termId, pupilId });
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/no-access");
    if (!(error instanceof InputError)) throw error;
    return <Message text={error.message} armId={armId} />;
  }
  const back = `/results/reports/${armId}?term=${data.term.id}`;
  if (!pupilId && !data.approval) {
    return <Message text={`${data.arm.label}: results are not approved yet. Open a pupil's card to preview it.`} armId={armId} back={back} />;
  }
  const title = pupilId ? data.cards[0]?.pupil.name ?? "Report card" : `${data.arm.label} · ${data.cards.length} report card${data.cards.length === 1 ? "" : "s"}`;
  return (
    <div className={styles.canvas} data-theme={data.school.theme}>
      <div className={styles.toolbar}>
        <Link href={back}>← {data.arm.label}</Link>
        <span className={styles.toolbarTitle}>
          {title} · {data.term.label}
        </span>
        <PrintButton label={data.approval ? "Print or save as PDF" : "Print preview"} />
      </div>
      <main className={styles.sheet}>
        {data.cards.map((card) => (
          <ReportCard key={card.pupil.id} data={data} card={card} />
        ))}
      </main>
    </div>
  );
}

function Message({ text, armId, back }: { text: string; armId: string; back?: string }) {
  return (
    <div className={styles.canvas}>
      <div className={styles.toolbar}>
        <Link href={back ?? `/results/reports/${armId}`}>← Back</Link>
      </div>
      <main className={styles.sheet}>
        <p>{text}</p>
      </main>
    </div>
  );
}
