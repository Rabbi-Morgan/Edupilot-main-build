// /fees/items/new — add a fee item. "Set up fee items" (Administration, Director, Accountant).
import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requirePermission } from "@/features/auth/current-user";
import { APPLIES_TO, SCHEDULES, getFeeItemForm } from "@/features/fees/items";
import { FeeItemForm } from "@/features/fees/ui/FeeItemForm";
import styles from "@/features/pupils/ui/people.module.css";

export const metadata: Metadata = { title: "Add fee item · Edupilot" };

export default async function NewFeeItemPage() {
  const actor = await requirePermission("fees.items");
  const form = (await getFeeItemForm(actor, null))!;
  return (
    <div className={styles.page}>
      <PageHeader title="Add fee item" subtitle="Billed on invoices issued from now on." />
      <FeeItemForm item={null} pupilIds="" classes={form.classes} appliesTo={APPLIES_TO} schedules={SCHEDULES} />
    </div>
  );
}
