// /print/id-cards?arm=…[&pupil=…] — pupil ID cards at real size on A4, outside the menu layout.
// "Print or save as PDF" opens the browser's print dialog (no PDF library, as for report cards).
// Each sheet of fronts is followed by its backs, mirrored, so a two-sided print lines up.
// Only cards already issued are drawn: Print on /pupils/id-cards issues them and logs the print.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { CARD_DESIGNS } from "@/features/id-cards/rules";
import { getPrintCards } from "@/features/id-cards/service";
import { IdCard } from "@/features/id-cards/ui/IdCard";
import styles from "@/features/id-cards/ui/id-cards-page.module.css";
import { PrintButton } from "@/features/reports/ui/PrintButton";

export const metadata: Metadata = { title: "ID cards · Edupilot" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export default async function PrintIdCardsPage({ searchParams }: PageProps<"/print/id-cards">) {
  const actor = await requireActor();
  const params = await searchParams;
  const armId = one(params.arm);
  const pupilId = one(params.pupil);
  if (!armId && !pupilId) redirect("/pupils/id-cards");

  let data;
  try {
    data = await getPrintCards(actor, pupilId ? { pupilIds: [pupilId] } : { armId });
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/no-access");
    throw error;
  }
  const back = `/pupils/id-cards${armId ? `?arm=${armId}` : ""}`;
  const landscape = CARD_DESIGNS.find((d) => d.key === data.design)?.landscape ?? false;
  // A4 at real card size: 9 portrait cards (3 × 3) or 8 landscape cards (2 × 4) per side.
  const sheets = chunk(data.cards, landscape ? 8 : 9);
  const perRow = landscape ? 2 : 3;
  const title = pupilId ? (data.cards[0]?.name ?? "ID card") : `${data.cards.length} ID card${data.cards.length === 1 ? "" : "s"}`;

  return (
    <div className={styles.canvas} data-theme={data.school.theme}>
      <div className={styles.toolbar}>
        <Link href={back}>← Pupil ID cards</Link>
        <span className={styles.toolbarTitle}>{title}</span>
        {data.cards.length > 0 && <PrintButton label="Print or save as PDF" />}
      </div>
      {data.cards.length === 0 && (
        <main className={styles.sheet}>
          <p>No printed cards here yet. Press Print on Pupil ID cards first.</p>
        </main>
      )}
      {sheets.map((cards, i) => (
        <div key={i}>
          <main className={`${styles.sheet} ${styles.pageBreak}`}>
            <p className={styles.sheetTitle}>Fronts · sheet {i + 1}</p>
            <div className={styles.grid}>
              {cards.map((c) => (
                <IdCard key={c.pupilId} design={data.design} side="front" school={data.school} pupil={c} />
              ))}
            </div>
          </main>
          <main className={`${styles.sheet} ${styles.pageBreak}`}>
            <p className={styles.sheetTitle}>Backs · sheet {i + 1}</p>
            {chunk(cards, perRow).map((row, r) => (
              <div key={r} className={`${styles.grid} ${styles.backs}`} style={{ marginBottom: "4mm" }}>
                {row.map((c) => (
                  <IdCard key={c.pupilId} design={data.design} side="back" school={data.school} pupil={c} />
                ))}
              </div>
            ))}
          </main>
        </div>
      ))}
    </div>
  );
}
