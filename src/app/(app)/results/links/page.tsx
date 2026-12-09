// /results/links — result links for a term (Figma A07.15 2121:3450): counts of active, opened,
// locked and revoked links, and one row per link. "Create links" for those who manage links.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { listResultLinks, mayOpenResultLinks, type LinkRow } from "@/features/result-links/links";
import { LINK_STATE } from "@/features/result-links/rules";
import { TermPicker } from "@/features/reports/ui/TermPicker";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Result links · Edupilot" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

export default async function ResultLinksPage({ searchParams }: PageProps<"/results/links">) {
  const actor = await requireActor();
  if (!mayOpenResultLinks(actor)) redirect("/no-access");
  const params = await searchParams;
  let data;
  try {
    data = await listResultLinks(actor, one(params.term));
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Result links" />
        <section className={styles.card}>
          <p className={styles.cardText}>{error.message}</p>
        </section>
      </div>
    );
  }
  const created = one(params.created);
  const had = Number(one(params.had) ?? 0);
  return (
    <div className={styles.page}>
      <PageHeader
        title="Result links"
        subtitle="Parents open a report with the link and the last four digits of their phone number."
        actions={can(actor, "result_links.manage") ? <ButtonLink href={`/results/links/new?term=${data.term.id}`}>Create links</ButtonLink> : undefined}
      />
      {created !== undefined && (
        <AlertBanner tone="success" title={`${created} link${created === "1" ? "" : "s"} created`}>
          {had > 0 ? `${had} pupil${had === 1 ? " already has" : "s already have"} a working link for this term. ` : ""}Open a link to copy it or send it on WhatsApp.
        </AlertBanner>
      )}
      <div className={styles.toolbar}>
        <TermPicker terms={data.terms} current={data.term.id} />
      </div>
      <section className={feeStyles.tiles} aria-label="Link counts">
        <StatCard label="Active" value={String(data.counts.active)} delta="Not revoked or expired" />
        <StatCard label="Opened" value={String(data.counts.opened)} delta="Parents who opened" />
        <StatCard label="Locked" value={String(data.counts.locked)} delta="Wrong digits 5 times" deltaTone="danger" />
        <StatCard label="Revoked" value={String(data.counts.revoked)} delta="Withdrawn by staff" deltaTone="neutral" />
      </section>
      <Table<LinkRow, "pupil" | "expires" | "opened" | "status" | "action">
        caption={`Result links · ${data.term.label}`}
        columns={[
          { key: "pupil", header: "Pupil" },
          { key: "className", header: "Class" },
          { key: "expires", header: "Expires" },
          { key: "opened", header: "Opened" },
          { key: "status", header: "Status" },
          { key: "action", header: "" },
        ]}
        rows={data.rows}
        rowKey={(r) => r.id}
        render={{
          pupil: (r) => <strong>{r.pupilName}</strong>,
          expires: (r) => formatDay(r.expiresOn),
          opened: (r) => (r.openCount > 0 ? `${r.openCount} time${r.openCount === 1 ? "" : "s"}` : r.failedAttempts > 0 ? `${r.failedAttempts} failed` : "Not yet"),
          status: (r) => <StatusChip tone={LINK_STATE[r.state].tone}>{LINK_STATE[r.state].label}</StatusChip>,
          action: (r) => <Link href={`/results/links/${r.id}`}>Open</Link>,
        }}
        empty="No result links for this term yet."
      />
    </div>
  );
}
