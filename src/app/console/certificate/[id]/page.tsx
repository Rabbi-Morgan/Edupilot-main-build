// /console/certificate/[id] — the erasure certificate on A4, to print or save as PDF (S25 step 4
// "certify"). Outside the console menu, like the licence invoice. It holds the fact of the
// erasure only: the school's name, who asked, the dates and how many rows were deleted.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { getErasure } from "@/features/platform/erasure";
import { requireOwner } from "@/features/platform/session";
import { Field } from "@/features/reports/ui/CardParts";
import { PrintButton } from "@/features/reports/ui/PrintButton";
import styles from "@/features/reports/ui/report-card.module.css";
import { formatDay, formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Erasure certificate · Edupilot", robots: { index: false } };

export default async function ErasureCertificatePage({ params }: PageProps<"/console/certificate/[id]">) {
  const owner = await requireOwner();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const e = await getErasure(owner, id);
  if (!e || e.status !== "erased" || !e.erasedAt) notFound();
  return (
    <div className={styles.canvas}>
      <div className={styles.toolbar}>
        <Link href={`/console/data/erasure/${e.id}`}>← Erasure</Link>
        <span className={styles.toolbarTitle}>{e.certificateNumber}</span>
        <PrintButton label="Print or save as PDF" />
      </div>
      <main className={styles.sheet}>
        <article className={styles.page} aria-label={`Erasure certificate ${e.certificateNumber}`}>
          <header className={styles.header}>
            <div className={styles.schoolBlock}>
              <span className={styles.schoolName}>Edupilot</span>
              <span className={styles.schoolLine}>School management platform</span>
            </div>
            <div className={styles.titleBlock}>
              <span className={styles.reportTitle}>Certificate of data erasure</span>
              <span className={styles.termTitle}>{e.certificateNumber}</span>
            </div>
          </header>
          <section className={feeStyles.receiptBox}>
            <Field label="School">{e.schoolName}</Field>
            <Field label="Requested in writing by">{e.signedBy}, letter dated {formatDay(e.signedOn)}</Field>
            <Field label="Final export made">{e.finalExportReadyAt ? formatWhen(e.finalExportReadyAt) : "—"}</Field>
            <Field label="Hold period ended">{formatDay(e.holdEndsOn)}</Field>
            <Field label="Erased">{formatWhen(e.erasedAt)} by {e.erasedBy}</Field>
            <Field label="Records deleted">{(e.rowsDeleted ?? 0).toLocaleString("en-NG")}</Field>
            <Field label="Backups">
              Every backup made after the erasure holds none of this school&apos;s data. Older backups expire by {e.backupsClearOn ? formatDay(e.backupsClearOn) : "—"}.
            </Field>
          </section>
          <p className={styles.schoolLine}>
            Every record of the school was deleted from the Edupilot database: pupils, guardians, staff, accounts, results, attendance, fees, payments, messages
            and files. Edupilot keeps only this certificate and the fact of the erasure in its platform audit.
          </p>
        </article>
      </main>
    </div>
  );
}
