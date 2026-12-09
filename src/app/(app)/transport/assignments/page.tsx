// /transport/assignments — pupils on buses (Figma A12.d6 / A12.m6): seats per route, warnings at
// 80 and 95 percent, and the list with route, stop, term and start date. Administrator and
// Administration assign; a full bus refuses another pupil (owner's choice).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatCard } from "@/components/StatCard/StatCard";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { seesTransport } from "@/features/transport/access";
import { assignPupilAction, endAssignmentAction } from "@/features/transport/actions";
import { assignmentChoices, listAssignments, pupilsWithoutBus } from "@/features/transport/assignments";
import { SEAT_ALMOST_FULL_PERCENT, SEAT_WARN_PERCENT } from "@/features/transport/rules";
import { todayIso } from "@/lib/dates";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Pupil assignment · Edupilot" };

export default async function AssignmentsPage() {
  const actor = await requireActor();
  if (!seesTransport(actor)) notFound();
  const assigns = can(actor, "transport.assign");
  const [page, choices, waiting] = await Promise.all([
    listAssignments(actor),
    assigns ? assignmentChoices(actor) : Promise.resolve([]),
    assigns ? pupilsWithoutBus(actor) : Promise.resolve([]),
  ]);
  const crowded = page.routes.filter((r) => r.level === "almost_full" || r.level === "full");
  const stopOptions = choices.flatMap((r) =>
    r.level === "no_bus"
      ? []
      : r.stopList.map((s) => ({ value: s.id, label: `${r.name} · ${s.name} (${s.zoneName})${r.level === "full" ? " · full" : ""}` })),
  );
  return (
    <div className={styles.page}>
      <PageHeader title="Pupil assignment" subtitle="Pupil, route, stop and term. Seats are checked on every assignment." />
      {page.routes.length > 0 && (
        <div className={feeStyles.tiles}>
          {page.routes.map((r) => (
            <StatCard
              key={r.id}
              label={r.name}
              value={r.capacity ? `${r.percent}%` : "–"}
              delta={r.capacity ? `${r.riders} of ${r.capacity} seats` : "No bus yet"}
              deltaTone={r.level === "almost_full" || r.level === "full" ? "danger" : "success"}
            />
          ))}
        </div>
      )}
      {crowded.map((r) => (
        <AlertBanner key={r.id} tone="warning" title={r.level === "full" ? `${r.name} is full` : `${r.name} is almost full`}>
          {r.name} is at {r.percent} percent. The screen warns at {SEAT_WARN_PERCENT} percent and again at {SEAT_ALMOST_FULL_PERCENT} percent; a full bus takes
          no more pupils.
        </AlertBanner>
      ))}
      <Table
        caption="Pupils on buses"
        columns={[
          { key: "pupilName", header: "Pupil" },
          { key: "className", header: "Class" },
          { key: "routeName", header: "Route" },
          { key: "stopName", header: "Stop" },
          { key: "zoneName", header: "Zone" },
          { key: "termLabel", header: "Term" },
          { key: "effectiveOn", header: "Effective" },
          ...(assigns ? [{ key: "end" as const, header: "Take off the bus", width: 260 }] : []),
        ]}
        rows={page.rows}
        rowKey={(r) => r.id}
        render={{
          pupilName: (r) => <strong>{r.pupilName}</strong>,
          effectiveOn: (r) => formatDay(r.effectiveOn),
          end: (r) => (
            <ActionForm action={endAssignmentAction} submitLabel="Take off" variant="secondary" className={feeStyles.inline}>
              <input type="hidden" name="assignmentId" value={r.id} />
              <Input label="Last day" name="endedOn" type="date" defaultValue={todayIso()} />
            </ActionForm>
          ),
        }}
        empty="No pupils on buses yet."
      />
      {assigns && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Assign a pupil</h2>
          <p className={styles.cardText}>
            The zone fee of the stop goes on the pupil&apos;s next invoice. A pupil already on a bus is moved: the old stop ends when the new one starts.
          </p>
          {stopOptions.length === 0 ? (
            <p className={styles.cardText}>Add a route with a bus and at least one stop first (Transport → Routes).</p>
          ) : (
            <ActionForm action={assignPupilAction} submitLabel="Assign pupil">
              <div className={styles.fieldGrid}>
                <Input label="Pupil's School ID" name="pupil" list="pupils-without-bus" helper="As on the pupil's profile" required />
                <Select label="Route and stop" name="stopId" placeholder="Choose a stop" options={stopOptions} required />
                <Input label="On the bus from" name="effectiveOn" type="date" defaultValue={todayIso()} required />
              </div>
              <datalist id="pupils-without-bus">
                {waiting.map((p) => (
                  <option key={p.id} value={p.admissionNumber}>{`${p.firstName} ${p.lastName}`}</option>
                ))}
              </datalist>
            </ActionForm>
          )}
        </section>
      )}
    </div>
  );
}
