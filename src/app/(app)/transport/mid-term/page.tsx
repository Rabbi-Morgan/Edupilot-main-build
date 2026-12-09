// /transport/mid-term — mid-term join or leave (Figma A12.d7 / A12.m7). Nothing is prorated for
// you: the Accountant enters a credit or charge and says why; it lands on the pupil's invoice for
// the open term and in the audit log. The Director sees the list.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { naira } from "@/features/fees/money";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { seesMidTerm } from "@/features/transport/access";
import { addMidTermChangeAction } from "@/features/transport/actions";
import { listMidTermChanges } from "@/features/transport/midterm";
import { todayIso } from "@/lib/dates";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Mid-term join or leave · Edupilot" };

export default async function MidTermPage() {
  const actor = await requireActor();
  if (!seesMidTerm(actor)) notFound();
  const changes = await listMidTermChanges(actor);
  const enters = can(actor, "transport.midterm");
  return (
    <div className={styles.page}>
      <PageHeader title="Mid-term join or leave" subtitle="Nothing is prorated for you. Enter a credit or a charge and say why." />
      <AlertBanner tone="info" title="Only the Accountant enters the line">
        The line lands on the pupil&apos;s invoice and in the audit log with your name and the time. The Director can view it.
      </AlertBanner>
      {enters && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>New adjustment</h2>
          <ActionForm action={addMidTermChangeAction} submitLabel="Save adjustment">
            <div className={styles.fieldGrid}>
              <Input label="Pupil's School ID" name="pupil" helper="As on the pupil's profile" required />
              <Select
                label="Change"
                name="kind"
                placeholder="Join or leave"
                options={[
                  { value: "join", label: "Joins the bus" },
                  { value: "leave", label: "Leaves the bus" },
                ]}
                required
              />
              <Input label="Effective date" name="effectiveOn" type="date" defaultValue={todayIso()} required />
              <Select
                label="Credit or charge"
                name="direction"
                placeholder="Choose"
                options={[
                  { value: "charge", label: "Charge (adds to the invoice)" },
                  { value: "credit", label: "Credit (reduces the bus fee)" },
                ]}
                required
              />
              <Input label="Amount (₦)" name="amount" inputMode="numeric" helper="You work this out." required />
            </div>
            <Input label="Reason (required)" name="reason" helper="Shown in the invoice history and the audit log." required />
          </ActionForm>
        </section>
      )}
      <Table
        caption="Mid-term changes"
        columns={[
          { key: "pupilName", header: "Pupil" },
          { key: "kind", header: "Change" },
          { key: "effectiveOn", header: "Effective" },
          { key: "amount", header: "Adjustment" },
          { key: "reason", header: "Reason" },
          { key: "enteredByName", header: "Entered by" },
        ]}
        rows={changes}
        rowKey={(c) => c.id}
        render={{
          pupilName: (c) => <strong>{c.pupilName}</strong>,
          kind: (c) => `${c.kind === "join" ? "Joins" : "Leaves"}${c.routeName ? ` ${c.routeName}` : " the bus"}`,
          effectiveOn: (c) => formatDay(c.effectiveOn),
          amount: (c) => (c.amount > 0 ? <StatusChip tone="info">{`Charge ${naira(c.amount)}`}</StatusChip> : <StatusChip tone="success">{`Credit ${naira(-c.amount)}`}</StatusChip>),
          enteredByName: (c) => `${c.enteredByName} · ${formatDay(c.createdAt.toISOString().slice(0, 10))}`,
        }}
        empty="No mid-term changes yet."
      />
    </div>
  );
}
