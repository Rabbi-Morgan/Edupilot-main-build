// /payroll/staff/[staffId] — Add or edit a pay record (Figma A19.10). Accountant only. The run
// copies the record when it starts, so a change never alters a past run.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requirePermission } from "@/features/auth/current-user";
import { savePayRecordAction } from "@/features/payroll/actions";
import { formatPayItems } from "@/features/payroll/rules";
import { getPayRecord } from "@/features/payroll/service";
import styles from "@/features/payroll/ui/payroll.module.css";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Pay record · Edupilot" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function PayRecordPage({ params }: PageProps<"/payroll/staff/[staffId]">) {
  const actor = await requirePermission("payroll.manage");
  const { staffId } = await params;
  if (!UUID.test(staffId)) notFound();
  let data;
  try {
    data = await getPayRecord(actor, staffId);
  } catch (error) {
    if (error instanceof InputError) notFound();
    throw error;
  }
  const { person, record } = data;
  return (
    <div className={styles.page}>
      <PageHeader
        title={record ? "Edit pay record" : "Add pay record"}
        subtitle={[person.name, person.position].filter(Boolean).join(" · ")}
        actions={<Link href="/payroll">Cancel</Link>}
      />
      <ActionForm action={savePayRecordAction} submitLabel="Save pay record" className={styles.card}>
        <input type="hidden" name="staffId" value={person.id} />
        <div className={styles.fields}>
          <Input label="Basic salary per month" name="basicSalary" required inputMode="numeric" defaultValue={record ? String(record.basicSalary) : ""} placeholder="₦210,000" />
          <Input label="Pay day" name="payDay" defaultValue={record?.payDay ?? ""} placeholder="Last working day" />
          <Input label="Bank" name="bankName" defaultValue={record?.bankName ?? ""} />
          <Input
            label="Account number"
            name="accountNumber"
            inputMode="numeric"
            defaultValue={record?.accountNumber ?? ""}
            helper="10 digits. Shown as ****1234 everywhere else."
          />
          <Input label="Account name" name="accountName" defaultValue={record?.accountName ?? person.name} />
          <label className={styles.label}>
            Fixed monthly allowances
            <textarea
              className={styles.textarea}
              name="allowances"
              defaultValue={formatPayItems(record?.allowances ?? [])}
              placeholder={"One per line, e.g.\nTransport, 15000\nHousing, 20000"}
            />
            <span className={styles.note}>Paid every month. Changes apply from the next run; past runs do not change.</span>
          </label>
        </div>
      </ActionForm>
      <AlertBanner tone="warning" title="Changes are logged">
        Salary and bank changes record who changed them and when.
      </AlertBanner>
    </div>
  );
}
