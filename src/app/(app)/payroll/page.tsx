// /payroll — Pay structure (Figma A19.4): each staff member's monthly pay. Accountant only; the
// Administrator and the Director never see it (plan S23).
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { naira } from "@/features/fees/money";
import { listPayStructure } from "@/features/payroll/service";
import styles from "@/features/payroll/ui/payroll.module.css";

export const metadata: Metadata = { title: "Pay structure · Edupilot" };

export default async function PayStructurePage() {
  const actor = await requirePermission("payroll.manage");
  const rows = await listPayStructure(actor);
  return (
    <div className={styles.page}>
      <PageHeader title="Pay structure" subtitle="Monthly pay for each staff member." />
      <AlertBanner title="Basic pay, allowances and deductions">
        Net pay is basic salary plus fixed allowances, less deductions entered in each run. Tax and pension are not calculated.
      </AlertBanner>
      <Table
        caption="Pay structure"
        columns={[
          { key: "name", header: "Staff" },
          { key: "position", header: "Position" },
          { key: "basic", header: "Basic salary" },
          { key: "allowancesTotal", header: "Allowances" },
          { key: "bank", header: "Bank" },
          { key: "account", header: "Account" },
          { key: "pay", header: "Pay" },
        ]}
        rows={rows}
        rowKey={(r) => r.staffId}
        render={{
          name: (r) => <strong>{r.name}</strong>,
          basic: (r) => (r.basic === null ? "No pay record" : naira(r.basic)),
          allowancesTotal: (r) => (r.basic === null ? "" : r.allowancesTotal ? naira(r.allowancesTotal) : "–"),
          bank: (r) => r.bank ?? "",
          pay: (r) =>
            r.basic === null ? (
              <ButtonLink size="sm" href={`/payroll/staff/${r.staffId}`}>
                Add
              </ButtonLink>
            ) : (
              <a href={`/payroll/staff/${r.staffId}`}>Edit</a>
            ),
        }}
        empty="No staff yet. Add staff under Staff first."
      />
      <p className={styles.note}>The Administrator cannot see this screen. Every change is logged with who and when.</p>
    </div>
  );
}
