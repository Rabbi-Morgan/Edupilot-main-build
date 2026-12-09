// /results/links/[id] — one result link (Figma A07.17 2121:4240): its state, attempts, opens,
// expiry and every event. Those who manage links can copy it, send it on WhatsApp to a guardian
// on record (click to chat: the number is never typed), unlock it and re-issue it. The Director
// can revoke it.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { addDays } from "@/features/fees/money";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { reissueResultLinkAction, revokeResultLinkAction, shareResultLinkAction, unlockResultLinkAction } from "@/features/result-links/actions";
import { getResultLink, mayOpenResultLinks } from "@/features/result-links/links";
import { DEFAULT_LINK_DAYS, LINK_STATE, MAX_DIGIT_ATTEMPTS } from "@/features/result-links/rules";
import { CopyLink } from "@/features/result-links/ui/CopyLink";
import { formatDateTime, formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Result link · Edupilot" };

const UUID = /^[0-9a-f-]{36}$/i;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

const EVENT_LABEL: Record<string, string> = {
  created: "Link created",
  shared: "Sent on WhatsApp",
  opened: "Opened by a parent",
  wrong_digits: "Wrong digits entered",
  locked: "Link locked",
  unlocked: "Link unlocked",
  revoked: "Link revoked",
  fee_blocked: "Fee notice shown instead of the report",
};

export default async function ResultLinkPage({ params, searchParams }: PageProps<"/results/links/[id]">) {
  const actor = await requireActor();
  if (!mayOpenResultLinks(actor)) redirect("/no-access");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const query = await searchParams;
  let link;
  try {
    link = await getResultLink(actor, id);
  } catch (error) {
    if (error instanceof InputError) notFound();
    throw error;
  }
  const manages = can(actor, "result_links.manage");
  const state = LINK_STATE[link.state];
  const error = one(query.error);
  const today = link.today;

  return (
    <div className={styles.page}>
      <PageHeader
        title={link.pupilName}
        subtitle={`${link.className} · ${link.term.label}`}
        actions={
          link.state !== "revoked" ? (
            <ActionForm action={revokeResultLinkAction} submitLabel="Revoke" pendingLabel="Revoking…" variant="danger">
              <input type="hidden" name="linkId" value={link.id} />
            </ActionForm>
          ) : undefined
        }
      >
        <Link href={`/results/links?term=${link.term.id}`}>← Result links</Link>
      </PageHeader>
      {one(query.reissued) && <AlertBanner tone="success" title="New link issued">The old link no longer opens. Send this one to the parent.</AlertBanner>}
      {error && <AlertBanner tone="danger" title="Not sent">{error}</AlertBanner>}
      {link.state === "locked" && link.lockedAt && (
        <AlertBanner tone="danger" title="Link locked">
          {MAX_DIGIT_ATTEMPTS} wrong attempts at {formatDateTime(link.lockedAt)}. An Administrator or Administration can unlock it. The Director can revoke it.
        </AlertBanner>
      )}
      <div>
        <StatusChip tone={state.tone}>{state.label}</StatusChip>
      </div>
      <section className={feeStyles.tiles} aria-label="Link numbers">
        <StatCard label="Attempts" value={`${link.failedAttempts} of ${MAX_DIGIT_ATTEMPTS}`} delta={`Locks at ${MAX_DIGIT_ATTEMPTS}`} deltaTone="neutral" />
        <StatCard label="Opened" value={String(link.openCount)} delta={link.openCount > 0 ? "Successful opens" : "No successful opens"} deltaTone="neutral" />
        <StatCard label="Expires" value={formatDay(link.expiresOn)} delta="Link end date" deltaTone="neutral" />
      </section>

      {manages && link.url && link.state === "active" && (
        <section className={styles.card} aria-label="Send the link">
          <h2 className={styles.cardTitle}>Send to a parent</h2>
          <p className={styles.cardText}>WhatsApp opens with the guardian&apos;s number on record and the message ready. Each send is recorded below.</p>
          <CopyLink url={link.url} />
          <div className={styles.stack}>
            {link.guardians.map((g) => (
              <form key={g.id} action={shareResultLinkAction} className={styles.toolbar}>
                <input type="hidden" name="linkId" value={link.id} />
                <input type="hidden" name="guardianId" value={g.id} />
                <span>
                  {g.name} · {g.phone}
                </span>
                <Button type="submit" variant="secondary" size="sm">
                  Send on WhatsApp
                </Button>
              </form>
            ))}
          </div>
        </section>
      )}

      {manages && (
        <section className={styles.card} aria-label="Change the link">
          {link.state === "locked" && (
            <ActionForm action={unlockResultLinkAction} submitLabel="Unlock" pendingLabel="Unlocking…" variant="secondary">
              <input type="hidden" name="linkId" value={link.id} />
            </ActionForm>
          )}
          <h2 className={styles.cardTitle}>Re-issue</h2>
          <p className={styles.cardText}>Makes a new link for this pupil and term. The current link stops working.</p>
          <ActionForm action={reissueResultLinkAction} submitLabel="Re-issue link" pendingLabel="Issuing…" variant="secondary">
            <input type="hidden" name="linkId" value={link.id} />
            <Input label="Expires on" name="expiresOn" type="date" required min={today} defaultValue={addDays(today, DEFAULT_LINK_DAYS)} />
          </ActionForm>
        </section>
      )}

      <Table
        caption="History"
        columns={[
          { key: "event", header: "Event" },
          { key: "byName", header: "By" },
          { key: "at", header: "When" },
        ]}
        rows={link.events}
        rowKey={(e) => e.id}
        render={{
          event: (e) => (
            <span>
              <strong>{EVENT_LABEL[e.event] ?? e.event}</strong>
              {e.detail ? ` · ${e.detail}` : ""}
            </span>
          ),
          at: (e) => formatDateTime(e.at),
        }}
        empty="Nothing yet."
      />
    </div>
  );
}
