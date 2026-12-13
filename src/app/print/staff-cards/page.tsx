// /print/staff-cards[?staff=…] — staff ID cards (S23) at real size on A4, laid out like the pupil
// sheet (/print/id-cards): fronts, then the backs mirrored for two-sided printing. Only cards
// already issued are drawn: Print on /staff/id-cards issues them and logs the print.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { CARD_DESIGNS } from "@/features/id-cards/rules";
import { getPrintStaffCards } from "@/features/id-cards/staff-cards";
import { IdCard } from "@/features/id-cards/ui/IdCard";
import styles from "@/features/id-cards/ui/id-cards-page.module.css";
import { PrintButton } from "@/features/reports/ui/PrintButton";

export const metadata: Metadata = { title: "Staff ID cards · Edupilot" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export default async function PrintStaffCardsPage({ searchParams }: PageProps<"/print/staff-cards">) {
  const actor = await requireActor();
  const params = await searchParams;
  const staffId = one(params.staff);
  if (staffId && !/^[0-9a-f-]{36}$/i.test(staffId)) redirect("/staff/id-cards");

  let data;
  try {
    data = await getPrintStaffCards(actor, staffId ? [staffId] : null);
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/no-access");
    throw error;
  }
  const back = "/staff/id-cards";
  const landscape = CARD_DESIGNS.find((d) => d.key === data.design)?.landscape ?? false;
  // A4 at real card size: 9 portrait cards (3 × 3) or 8 landscape cards (2 × 4) per side.
  const sheets = chunk(data.cards, landscape ? 8 : 9);
  const perRow = landscape ? 2 : 3;
  const title = staffId ? (data.cards[0]?.name ?? "ID card") : `${data.cards.length} ID card${data.cards.length === 1 ? "" : "s"}`;

  return (
    <div className={styles.canvas} data-theme={data.school.theme}>
      <div className={styles.toolbar}>
        <Link href={back}>← Staff ID cards</Link>
        <span className={styles.toolbarTitle}>{title}</span>
        {data.cards.length > 0 && <PrintButton label="Print or save as PDF" />}
      </div>
      {data.cards.length === 0 && (
        <main className={styles.sheet}>
          <p>No printed cards here yet. Press Print on Staff ID cards first.</p>
        </main>
      )}
      {sheets.map((cards, i) => (
        <div key={i}>
          <main className={`${styles.sheet} ${styles.pageBreak}`}>
            <p className={styles.sheetTitle}>Fronts · sheet {i + 1}</p>
            <div className={styles.grid}>
              {cards.map((c) => (
                <IdCard key={c.staffId} kind="staff" design={data.design} side="front" school={data.school} pupil={c} />
              ))}
            </div>
          </main>
          <main className={`${styles.sheet} ${styles.pageBreak}`}>
            <p className={styles.sheetTitle}>Backs · sheet {i + 1}</p>
            {chunk(cards, perRow).map((row, r) => (
              <div key={r} className={`${styles.grid} ${styles.backs}`} style={{ marginBottom: "4mm" }}>
                {row.map((c) => (
                  <IdCard key={c.staffId} kind="staff" design={data.design} side="back" school={data.school} pupil={c} />
                ))}
              </div>
            ))}
          </main>
        </div>
      ))}
    </div>
  );
}
