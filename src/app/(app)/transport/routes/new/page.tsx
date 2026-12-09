// /transport/routes/new — a new route: its name and bus. Stops are added on the route page.
// No Figma frame for this form (DESIGN-GAPS.md): the A12.d2 header fields as a card.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { requirePermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { saveRouteAction } from "@/features/transport/actions";
import { listVehicles } from "@/features/transport/setup";

export const metadata: Metadata = { title: "Add route · Edupilot" };

export default async function NewRoutePage() {
  const actor = await requirePermission("transport.manage");
  const buses = await listVehicles(actor);
  return (
    <div className={styles.page}>
      <PageHeader title="Add route" subtitle="Name the route and choose its bus. You add the stops next." />
      <section className={styles.card}>
        <ActionForm action={saveRouteAction} submitLabel="Add route">
          <div className={styles.fieldGrid}>
            <Input label="Route name" name="name" placeholder="Route 3 · Lekki Phase 1" required />
            <Select
              label="Bus"
              name="vehicleId"
              defaultValue=""
              options={[{ value: "", label: "No bus yet" }, ...buses.map((b) => ({ value: b.id, label: `${b.plate} · ${b.capacity} seats` }))]}
              helper="The bus sets how many pupils the route can take."
            />
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
