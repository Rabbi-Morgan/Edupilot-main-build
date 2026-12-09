// /fees/items — what the school bills (Figma A08.4 / A08.m3), and the two fee settings.
// Seeing: "Set up fee items" or "View fees and revenue". Changing: "Set up fee items"
// (Administration, Director, Accountant).
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireAnyPermission } from "@/features/auth/current-user";
import { saveFeeSettingsAction } from "@/features/fees/actions";
import { getFeeSettings, listFeeItems } from "@/features/fees/items";
import { naira } from "@/features/fees/money";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";

export const metadata: Metadata = { title: "Fee items · Edupilot" };

export default async function FeeItemsPage({ searchParams }: PageProps<"/fees/items">) {
  const actor = await requireAnyPermission("fees.items", "fees.view");
  const { saved } = await searchParams;
  const [items, settings] = await Promise.all([listFeeItems(actor), getFeeSettings(actor)]);
  const edits = can(actor, "fees.items");
  return (
    <div className={styles.page}>
      <PageHeader
        title="Fee items"
        subtitle="What each class is billed per term."
        actions={edits ? <ButtonLink href="/fees/items/new">Add fee item</ButtonLink> : undefined}
      />
      {saved && <AlertBanner tone="success" title="Fee item saved" />}
      <AlertBanner tone="info" title="Changes apply to new invoices only">
        Invoices already issued keep their amounts. Use an adjustment on the invoice to change them.
      </AlertBanner>
      <Table
        caption="Fee items"
        columns={[
          { key: "name", header: "Fee item" },
          { key: "appliesToLabel", header: "Applies to" },
          { key: "amount", header: "Amount" },
          { key: "scheduleLabel", header: "Billed" },
          { key: "status", header: "Status" },
          ...(edits ? [{ key: "edit" as const, header: "", width: 80 }] : []),
        ]}
        rows={items}
        rowKey={(r) => r.id}
        render={{
          name: (r) => (
            <span>
              <strong>{r.name}</strong>
              {r.blocksAccess && (
                <>
                  {" "}
                  <StatusChip tone="warning">Fee block</StatusChip>
                </>
              )}
              {r.allowInstalments && (
                <>
                  {" "}
                  <StatusChip tone="info">Instalments</StatusChip>
                </>
              )}
            </span>
          ),
          amount: (r) => naira(r.amount),
          status: (r) => <StatusChip tone={r.status === "active" ? "success" : "neutral"}>{r.status === "active" ? "Active" : "Draft"}</StatusChip>,
          edit: (r) => (
            <Link className={feeStyles.link} href={`/fees/items/${r.id}`}>
              Edit
            </Link>
          ),
        }}
        empty="No fee items yet. Nothing is predefined: add what your school charges."
      />
      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Fee settings</h2>
        <p className={styles.cardText}>
          Unpaid school fees hide report cards and results from parents from this many weeks after the term opens. With 6 weeks, the block starts on day 43.
        </p>
        {edits ? (
          <ActionForm action={saveFeeSettingsAction} submitLabel="Save settings" variant="secondary">
            <div className={styles.fieldGrid}>
              <Input label="Weeks before the fee block" name="weeks" inputMode="numeric" defaultValue={String(settings.weeks)} required />
              <Input label="Days until an invoice is due" name="dueDays" inputMode="numeric" defaultValue={String(settings.dueDays)} required />
            </div>
          </ActionForm>
        ) : (
          <p className={styles.muted}>
            Fee block after {settings.weeks} weeks · invoices due {settings.dueDays} days after issue.
          </p>
        )}
      </section>
    </div>
  );
}
