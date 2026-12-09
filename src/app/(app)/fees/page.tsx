// /fees — Fees and payments (Figma A08, Accountant · Payments to confirm). Tabs: All invoices,
// To confirm, Overdue, Receipts. The four tiles and the session totals are only for "View fees
// and revenue" (Accountant, Director: plan S9 acceptance). Administration sees the lists to
// record payments and override the block. Figma's "Export statement" and search are later work
// (docs/BACKLOG.md); "Record payment" is on each invoice, where the reference is typed.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { Tabs } from "@/components/Tabs/Tabs";
import { requireActor } from "@/features/auth/current-user";
import { mayOpenInvoices } from "@/features/fees/access";
import { issueInvoicesAction } from "@/features/fees/actions";
import { getFeesOverview, type ClaimRow } from "@/features/fees/invoices";
import { INVOICE_STATUS, PAYMENT_STATUS } from "@/features/fees/ledger-calc";
import { naira, nairaShort } from "@/features/fees/money";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { ConfirmPanel } from "@/features/fees/ui/ConfirmPanel";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { TermPicker } from "@/features/reports/ui/TermPicker";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Fees and payments · Edupilot" };

const TABS = ["all", "confirm", "overdue", "receipts"] as const;
type Tab = (typeof TABS)[number];
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

export default async function FeesPage({ searchParams }: PageProps<"/fees">) {
  const actor = await requireActor();
  if (!mayOpenInvoices(actor)) redirect("/no-access");
  const params = await searchParams;
  const tab: Tab = TABS.find((t) => t === one(params.tab)) ?? "all";
  const q = (one(params.q) ?? "").trim().toLowerCase();
  const saved = one(params.saved);
  const data = await getFeesOverview(actor, one(params.term));
  const termQuery = `term=${data.term.id}`;

  const match = (row: { pupilName: string; admissionNumber?: string; number?: string }) =>
    !q || [row.pupilName, row.admissionNumber ?? "", row.number ?? ""].some((v) => v.toLowerCase().includes(q));
  const invoices = data.invoices.filter((i) => (tab === "overdue" ? i.status === "overdue" : true)).filter(match);
  const selected: ClaimRow | undefined = data.toConfirm.find((c) => c.id === one(params.payment)) ?? data.toConfirm[0];
  const totals = data.termTotals;
  const awaitingSum = data.toConfirm.reduce((sum, c) => sum + c.claimedAmount, 0);

  return (
    <div className={styles.page}>
      <PageHeader title="Fees and payments" subtitle={`${data.term.label} · ${data.invoices.length} invoices · Amounts in naira`} />
      <div className={styles.toolbar}>
        <TermPicker terms={data.terms} current={data.term.id} />
      </div>

      {saved && (
        <AlertBanner tone="success" title={saved === "rejected" ? "Payment rejected" : `Payment confirmed · receipt ${saved}`}>
          {saved === "rejected" ? "The claim stays in the invoice's history with your reason." : "The parent is emailed the receipt if “Payment confirmed” messages are on."}
        </AlertBanner>
      )}
      {data.blockedCount > 0 && (
        <AlertBanner tone="warning" title="Fee block is on">
          {data.blockedCount} pupil{data.blockedCount === 1 ? " has" : "s have"} unpaid school fees past the block date, so parents will not see their results.
          Staff still see every report card. Administration, the Accountant and the Director can lift a block on the invoice.
        </AlertBanner>
      )}

      {totals && data.sessionTotals && (
        <>
          <section className={feeStyles.tiles} aria-label="Term totals">
            <StatCard label="Billed this term" value={nairaShort(totals.billed)} delta={`${totals.invoices} invoices`} deltaTone="neutral" />
            <StatCard
              label="Collected"
              value={nairaShort(totals.collected)}
              delta={totals.billed ? `${Math.round((totals.collected / totals.billed) * 100)}% of billed` : "Nothing billed yet"}
            />
            <StatCard label="Outstanding" value={nairaShort(totals.outstanding)} delta={`${totals.owing} pupil${totals.owing === 1 ? "" : "s"}`} deltaTone="danger" />
            <StatCard label="Awaiting confirmation" value={String(data.toConfirm.length)} delta={`${nairaShort(awaitingSum)} in transfers`} deltaTone="neutral" />
          </section>
          <p className={feeStyles.sessionLine}>
            <strong>Session {data.term.sessionName}:</strong> billed {naira(data.sessionTotals.billed)} · collected {naira(data.sessionTotals.collected)} · outstanding{" "}
            {naira(data.sessionTotals.outstanding)}
          </p>
        </>
      )}

      {can(actor, "fees.view") && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Issue invoices</h2>
          <p className={styles.cardText}>
            Bills every pupil who has no invoice for {data.term.label} yet, from the active fee items. Issued invoices never change when fee items do.
            Parents are emailed their invoice with the school&apos;s bank account if “New invoice” messages are on.
          </p>
          <ActionForm action={issueInvoicesAction} submitLabel={`Issue invoices for ${data.term.label}`}>
            <input type="hidden" name="termId" value={data.term.id} />
          </ActionForm>
        </section>
      )}

      <Tabs
        label="Fee lists"
        items={[
          { href: `/fees?${termQuery}&tab=all`, label: "All invoices", active: tab === "all" },
          { href: `/fees?${termQuery}&tab=confirm`, label: `To confirm (${data.toConfirm.length})`, active: tab === "confirm" },
          { href: `/fees?${termQuery}&tab=overdue`, label: "Overdue", active: tab === "overdue" },
          { href: `/fees?${termQuery}&tab=receipts`, label: "Receipts", active: tab === "receipts" },
        ]}
      />

      {(tab === "all" || tab === "overdue") && (
        <>
          <form className={styles.search}>
            <input type="hidden" name="term" value={data.term.id} />
            <input type="hidden" name="tab" value={tab} />
            <Input label="Find a pupil or invoice" name="q" defaultValue={q} placeholder="Name, School ID or INV-…" />
            <Button type="submit" variant="secondary">
              Find
            </Button>
          </form>
          <Table
            caption={tab === "overdue" ? "Overdue invoices" : "Invoices"}
            columns={[
              { key: "pupilName", header: "Pupil" },
              { key: "className", header: "Class" },
              { key: "number", header: "Invoice" },
              { key: "total", header: "Billed" },
              { key: "balance", header: "Balance" },
              { key: "status", header: "Status" },
            ]}
            rows={invoices}
            rowKey={(r) => r.id}
            render={{
              pupilName: (r) => (
                <Link className={styles.personName} href={`/fees/invoices/${r.id}`}>
                  {r.pupilName}
                </Link>
              ),
              number: (r) => <span className={styles.mono}>{r.number}</span>,
              total: (r) => naira(r.total),
              balance: (r) => naira(r.balance),
              status: (r) => (
                <span className={styles.chips}>
                  <StatusChip tone={INVOICE_STATUS[r.status].tone}>{INVOICE_STATUS[r.status].label}</StatusChip>
                  {r.awaiting > 0 && <StatusChip tone="info">Awaiting</StatusChip>}
                  {r.plan && <StatusChip tone="brand">Instalments</StatusChip>}
                </span>
              ),
            }}
            empty={data.invoices.length ? "No invoices match." : "No invoices for this term yet."}
          />
        </>
      )}

      {tab === "confirm" && (
        <div className={feeStyles.split}>
          <Table
            caption="Payments to confirm"
            columns={[
              { key: "pupilName", header: "Pupil" },
              { key: "className", header: "Class" },
              { key: "claimedAmount", header: "Amount" },
              { key: "status", header: "Status" },
            ]}
            rows={data.toConfirm}
            rowKey={(r) => r.id}
            render={{
              pupilName: (r) => (
                <Link className={styles.personName} href={`/fees?${termQuery}&tab=confirm&payment=${r.id}`} aria-current={r.id === selected?.id ? "true" : undefined}>
                  {r.pupilName}
                </Link>
              ),
              claimedAmount: (r) => naira(r.claimedAmount),
              status: () => <StatusChip tone="info">Awaiting</StatusChip>,
            }}
            empty="Nothing to confirm."
          />
          {selected && <ConfirmPanel claim={selected} canConfirm={can(actor, "payments.confirm")} back="overview" />}
        </div>
      )}

      {tab === "receipts" && (
        <Table
          caption="Receipts"
          columns={[
            { key: "receiptNumber", header: "Receipt" },
            { key: "pupilName", header: "Pupil" },
            { key: "invoiceNumber", header: "Invoice" },
            { key: "confirmedAmount", header: "Amount" },
            { key: "decidedAt", header: "Confirmed" },
            { key: "status", header: "Status" },
          ]}
          rows={data.receipts}
          rowKey={(r) => r.id}
          render={{
            receiptNumber: (r) => (
              <Link className={feeStyles.link} href={`/print/receipts/${r.id}`}>
                {r.receiptNumber}
              </Link>
            ),
            invoiceNumber: (r) => (
              <Link className={styles.mono} href={`/fees/invoices/${r.invoiceId}`}>
                {r.invoiceNumber}
              </Link>
            ),
            confirmedAmount: (r) => naira(r.confirmedAmount ?? 0),
            decidedAt: (r) => formatDateTime(r.decidedAt),
            status: (r) => <StatusChip tone={PAYMENT_STATUS[r.status].tone}>{PAYMENT_STATUS[r.status].label}</StatusChip>,
          }}
          empty="No receipts for this term yet."
        />
      )}
    </div>
  );
}
