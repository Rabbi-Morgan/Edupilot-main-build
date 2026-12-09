// /fees/items/[id] — edit a fee item. "Set up fee items". Invoices already issued keep their copy.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requirePermission } from "@/features/auth/current-user";
import { APPLIES_TO, SCHEDULES, getFeeItemForm } from "@/features/fees/items";
import { FeeItemForm } from "@/features/fees/ui/FeeItemForm";
import styles from "@/features/pupils/ui/people.module.css";

export const metadata: Metadata = { title: "Edit fee item · Edupilot" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function EditFeeItemPage({ params }: PageProps<"/fees/items/[id]">) {
  const actor = await requirePermission("fees.items");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const form = await getFeeItemForm(actor, id);
  if (!form?.item) notFound();
  return (
    <div className={styles.page}>
      <PageHeader title={`Edit ${form.item.name}`} subtitle="Changes apply to new invoices only." />
      <FeeItemForm item={form.item} pupilIds={form.pupilIds} classes={form.classes} appliesTo={APPLIES_TO} schedules={SCHEDULES} />
    </div>
  );
}
