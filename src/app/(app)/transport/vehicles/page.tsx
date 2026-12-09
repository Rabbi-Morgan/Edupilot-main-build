// /transport/vehicles — school buses (Figma A12.d3 / A12.m3): plate, seats, make, status.
// The Administrator adds and edits them (?edit=<id> opens the form with that bus).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { seesTransport } from "@/features/transport/access";
import { saveVehicleAction } from "@/features/transport/actions";
import { listRoutes } from "@/features/transport/overview";
import { listVehicles } from "@/features/transport/setup";
import { dayOrDash } from "@/features/transport/ui/chips";

export const metadata: Metadata = { title: "Vehicles · Edupilot" };

export default async function VehiclesPage({ searchParams }: PageProps<"/transport/vehicles">) {
  const actor = await requireActor();
  if (!seesTransport(actor)) notFound();
  const { edit } = await searchParams;
  const [buses, routes] = await Promise.all([listVehicles(actor), listRoutes(actor)]);
  const manages = can(actor, "transport.manage");
  const editing = buses.find((b) => b.id === edit);
  const routeOf = (id: string) => routes.filter((r) => r.vehicleId === id);
  const seats = buses.filter((b) => b.status === "active").reduce((sum, b) => sum + b.capacity, 0);
  return (
    <div className={styles.page}>
      <PageHeader title="Vehicles" subtitle={`${buses.length} bus${buses.length === 1 ? "" : "es"} · ${seats} seats on the road.`} />
      <div className={feeStyles.tiles}>
        <StatCard label="Buses" value={String(buses.length)} />
        <StatCard label="On the road" value={String(buses.filter((b) => b.status === "active").length)} />
        <StatCard label="Off the road" value={String(buses.filter((b) => b.status === "off_road").length)} />
        <StatCard label="Seats" value={String(seats)} delta="Buses on the road" />
      </div>
      <Table
        caption="Buses"
        columns={[
          { key: "plate", header: "Plate" },
          { key: "makeModel", header: "Make and model" },
          { key: "capacity", header: "Seats" },
          { key: "route", header: "Route" },
          { key: "lastServiceOn", header: "Last service" },
          { key: "status", header: "Status" },
          ...(manages ? [{ key: "edit" as const, header: "", width: 80 }] : []),
        ]}
        rows={buses}
        rowKey={(b) => b.id}
        render={{
          plate: (b) => <strong>{b.plate}</strong>,
          makeModel: (b) => b.makeModel || "–",
          route: (b) => routeOf(b.id).map((r) => r.name).join(", ") || "–",
          lastServiceOn: (b) => dayOrDash(b.lastServiceOn),
          status: (b) => (b.status === "active" ? <StatusChip tone="success">On the road</StatusChip> : <StatusChip tone="warning">Off the road</StatusChip>),
          edit: (b) => (
            <Link className={feeStyles.link} href={`/transport/vehicles?edit=${b.id}`}>
              Edit
            </Link>
          ),
        }}
        empty="No buses yet."
      />
      {manages && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>{editing ? `Edit bus ${editing.plate}` : "Add a bus"}</h2>
          <ActionForm key={editing?.id ?? "new"} action={saveVehicleAction} submitLabel={editing ? "Save bus" : "Add bus"} variant="secondary">
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <div className={styles.fieldGrid}>
              <Input label="Plate number" name="plate" defaultValue={editing?.plate} placeholder="BUS-03" required />
              <Input label="Pupil seats" name="capacity" inputMode="numeric" defaultValue={editing ? String(editing.capacity) : ""} required />
              <Input label="Make and model" name="makeModel" defaultValue={editing?.makeModel} placeholder="Toyota Coaster" />
              <Input label="Last service" name="lastServiceOn" type="date" defaultValue={editing?.lastServiceOn ?? ""} />
              <Select
                label="Status"
                name="status"
                defaultValue={editing?.status ?? "active"}
                options={[
                  { value: "active", label: "On the road" },
                  { value: "off_road", label: "Off the road (service, repair)" },
                ]}
              />
            </div>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
