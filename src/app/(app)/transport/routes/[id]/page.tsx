// /transport/routes/[id] — one route (Figma A12.d2 / A12.m2): ordered stops with morning and
// afternoon times, the bus and driver, and the pupils on it. The Administrator changes the
// route and its stops; reordering is with up and down buttons (Figma "drag to reorder").
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { seesTransport } from "@/features/transport/access";
import { addStopAction, moveStopAction, removeStopAction, saveRouteAction } from "@/features/transport/actions";
import { getRoute } from "@/features/transport/overview";
import { listVehicles, listZones } from "@/features/transport/setup";
import { dayOrDash, SeatChip } from "@/features/transport/ui/chips";
import transportStyles from "@/features/transport/ui/transport.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Route · Edupilot" };

export default async function RoutePage({ params, searchParams }: PageProps<"/transport/routes/[id]">) {
  const actor = await requireActor();
  if (!seesTransport(actor)) notFound();
  const { id } = await params;
  const { error } = await searchParams;
  const detail = await getRoute(actor, id);
  if (!detail) notFound();
  const manages = can(actor, "transport.manage");
  const [buses, zones] = manages ? await Promise.all([listVehicles(actor), listZones(actor)]) : [[], []];
  const { route } = detail;
  const subtitle = [route.plate ? `Bus ${route.plate}` : "No bus yet", route.driver?.name, `${route.riders} pupil${route.riders === 1 ? "" : "s"}`]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className={styles.page}>
      <PageHeader
        title={route.name}
        subtitle={subtitle}
        actions={can(actor, "transport.assign") ? <ButtonLink href="/transport/assignments" variant="secondary">Assign pupils</ButtonLink> : undefined}
      />
      {typeof error === "string" && <AlertBanner tone="danger" title="Not changed">{error}</AlertBanner>}
      <div className={feeStyles.split}>
        <div className={styles.stack}>
          <h2 className={styles.cardTitle}>Stops</h2>
          <Table
            caption="Stops in order"
            columns={[
              { key: "position", header: "Order", width: 64 },
              { key: "name", header: "Stop" },
              { key: "zoneName", header: "Zone" },
              { key: "morningAt", header: "Morning" },
              { key: "afternoonAt", header: "Afternoon" },
              { key: "pupils", header: "Pupils" },
              ...(manages ? [{ key: "tools" as const, header: "", width: 190 }] : []),
            ]}
            rows={detail.stops}
            rowKey={(s) => s.id}
            render={{
              name: (s) => <strong>{s.name}</strong>,
              morningAt: (s) => s.morningAt || "–",
              afternoonAt: (s) => s.afternoonAt || "–",
              tools: (s) => (
                <span className={transportStyles.tools}>
                  {(["up", "down"] as const).map((direction) => (
                    <form key={direction} action={moveStopAction}>
                      <input type="hidden" name="stopId" value={s.id} />
                      <input type="hidden" name="direction" value={direction} />
                      <Button type="submit" variant="secondary" aria-label={`Move ${s.name} ${direction}`}>
                        {direction === "up" ? "↑" : "↓"}
                      </Button>
                    </form>
                  ))}
                  <form action={removeStopAction}>
                    <input type="hidden" name="stopId" value={s.id} />
                    <input type="hidden" name="routeId" value={route.id} />
                    <Button type="submit" variant="secondary" aria-label={`Remove ${s.name}`}>
                      Remove
                    </Button>
                  </form>
                </span>
              ),
            }}
            empty="No stops yet."
          />
          <h2 className={styles.cardTitle}>Pupils on this route</h2>
          <Table
            caption="Pupils on this route"
            columns={[
              { key: "name", header: "Pupil" },
              { key: "className", header: "Class" },
              { key: "stopName", header: "Stop" },
              { key: "effectiveOn", header: "From" },
            ]}
            rows={detail.pupils}
            rowKey={(p) => p.assignmentId}
            render={{ name: (p) => <strong>{p.name}</strong>, effectiveOn: (p) => formatDay(p.effectiveOn) }}
            empty="No pupils on this route yet."
          />
        </div>
        <div className={styles.stack}>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Bus and driver</h2>
            <dl className={styles.stack}>
              <div className={styles.readField}>
                <dt className={styles.readLabel}>Bus</dt>
                <dd className={styles.readValue}>{route.plate ? `${route.plate} · ${route.capacity} seats` : "No bus yet"}</dd>
              </div>
              <div className={styles.readField}>
                <dt className={styles.readLabel}>Driver</dt>
                <dd className={styles.readValue}>{route.driver ? [route.driver.name, route.driver.phone].filter(Boolean).join(" · ") : "–"}</dd>
              </div>
              <div className={styles.readField}>
                <dt className={styles.readLabel}>Assistant</dt>
                <dd className={styles.readValue}>{route.assistant ?? "–"}</dd>
              </div>
              <div className={styles.readField}>
                <dt className={styles.readLabel}>Last service</dt>
                <dd className={styles.readValue}>{dayOrDash(detail.lastServiceOn)}</dd>
              </div>
              <div className={styles.readField}>
                <dt className={styles.readLabel}>Seats</dt>
                <dd className={styles.readValue}>
                  <SeatChip level={route.level} percent={route.percent} />
                </dd>
              </div>
            </dl>
          </section>
          <AlertBanner tone="info" title="The bus fee follows the zone">
            Each stop belongs to a zone. Pupils added here are billed their stop&apos;s zone fee on their next invoice.
          </AlertBanner>
          {manages && (
            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Add a stop</h2>
              {zones.length === 0 ? (
                <p className={styles.cardText}>Add a zone first (Transport → Zones and zone fees). Every stop belongs to one zone.</p>
              ) : (
                <ActionForm action={addStopAction} submitLabel="Add stop" variant="secondary">
                  <input type="hidden" name="routeId" value={route.id} />
                  <Input label="Stop name" name="name" placeholder="Admiralty Way gate" required />
                  <Select label="Zone" name="zoneId" placeholder="Choose a zone" options={zones.map((z) => ({ value: z.id, label: z.name }))} required />
                  <div className={styles.fieldGrid}>
                    <Input label="Morning pick-up" name="morningAt" placeholder="06:40" />
                    <Input label="Afternoon drop-off" name="afternoonAt" placeholder="16:20" />
                  </div>
                </ActionForm>
              )}
            </section>
          )}
          {manages && (
            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Edit route</h2>
              <ActionForm action={saveRouteAction} submitLabel="Save route" variant="secondary">
                <input type="hidden" name="id" value={route.id} />
                <Input label="Route name" name="name" defaultValue={route.name} required />
                <Select
                  label="Bus"
                  name="vehicleId"
                  defaultValue={route.vehicleId ?? ""}
                  options={[{ value: "", label: "No bus yet" }, ...buses.map((b) => ({ value: b.id, label: `${b.plate} · ${b.capacity} seats` }))]}
                />
              </ActionForm>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
