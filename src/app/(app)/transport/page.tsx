// /transport — routes (Figma A12.d1 / A12.m1): each route's bus, driver, stops and seats taken.
// Seeing: Administrator, Director, Administration. Adding routes: "Set up buses, routes and zones".
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { seesTransport } from "@/features/transport/access";
import { listRoutes } from "@/features/transport/overview";
import { listVehicles } from "@/features/transport/setup";
import { SeatChip } from "@/features/transport/ui/chips";

export const metadata: Metadata = { title: "Transport · Edupilot" };

export default async function TransportPage() {
  const actor = await requireActor();
  if (!seesTransport(actor)) notFound();
  const [routes, buses] = await Promise.all([listRoutes(actor), listVehicles(actor)]);
  const riders = routes.reduce((sum, r) => sum + r.riders, 0);
  const seats = routes.reduce((sum, r) => sum + (r.capacity ?? 0), 0);
  const offRoad = buses.filter((b) => b.status === "off_road").length;
  return (
    <div className={styles.page}>
      <PageHeader
        title="Transport"
        subtitle={`${routes.length} route${routes.length === 1 ? "" : "s"} · ${riders} pupil${riders === 1 ? "" : "s"} ride the school bus.`}
        actions={can(actor, "transport.manage") ? <ButtonLink href="/transport/routes/new">Add route</ButtonLink> : undefined}
      />
      <div className={feeStyles.tiles}>
        <StatCard label="Routes" value={String(routes.length)} delta={`${routes.filter((r) => r.vehicleId).length} with a bus`} />
        <StatCard label="Pupils on buses" value={String(riders)} delta={`${seats} seats in all`} />
        <StatCard label="Buses" value={String(buses.length)} delta={offRoad ? `${offRoad} off the road` : "All on the road"} deltaTone={offRoad ? "danger" : "success"} />
        <StatCard label="Seats free" value={String(Math.max(0, seats - riders))} delta="Across all routes" />
      </div>
      <Table
        caption="Routes"
        columns={[
          { key: "name", header: "Route" },
          { key: "plate", header: "Bus" },
          { key: "driver", header: "Driver" },
          { key: "stops", header: "Stops" },
          { key: "riders", header: "Pupils" },
          { key: "level", header: "Status" },
          { key: "open", header: "", width: 80 },
        ]}
        rows={routes}
        rowKey={(r) => r.id}
        render={{
          name: (r) => <strong>{r.name}</strong>,
          plate: (r) => r.plate ?? "–",
          driver: (r) => r.driver?.name ?? "–",
          riders: (r) => (r.capacity ? `${r.riders} of ${r.capacity}` : String(r.riders)),
          level: (r) => <SeatChip level={r.level} percent={r.percent} />,
          open: (r) => (
            <Link className={feeStyles.link} href={`/transport/routes/${r.id}`}>
              Open
            </Link>
          ),
        }}
        empty="No routes yet. Add the buses and zones first, then a route with its stops."
      />
    </div>
  );
}
