// /transport/crew — drivers and assistants (Figma A12.d4 / A12.m4). They are staff records
// (category "Drivers and support", owner's choice); transport adds the role, licence expiry
// and bus. Licence expiry: valid, "Expires in N days" within 30 days, or expired.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatCard } from "@/components/StatCard/StatCard";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { todayIso } from "@/lib/dates";
import { seesTransport } from "@/features/transport/access";
import { saveCrewAction } from "@/features/transport/actions";
import { licenceState } from "@/features/transport/rules";
import { crewCandidates, listCrew, listVehicles } from "@/features/transport/setup";
import { dayOrDash, LicenceChip } from "@/features/transport/ui/chips";

export const metadata: Metadata = { title: "Drivers and assistants · Edupilot" };

export default async function CrewPage({ searchParams }: PageProps<"/transport/crew">) {
  const actor = await requireActor();
  if (!seesTransport(actor)) notFound();
  const { edit } = await searchParams;
  const manages = can(actor, "transport.manage");
  const [crew, buses, candidates] = await Promise.all([listCrew(actor), listVehicles(actor), manages ? crewCandidates(actor) : Promise.resolve([])]);
  const today = todayIso();
  const rows = crew.map((c) => ({ ...c, licence: licenceState(c.licenceExpiresOn, today) }));
  const drivers = rows.filter((r) => r.role === "driver");
  const editing = rows.find((r) => r.id === edit);
  const busOptions = [{ value: "", label: "No bus yet" }, ...buses.map((b) => ({ value: b.id, label: b.plate }))];
  return (
    <div className={styles.page}>
      <PageHeader title="Drivers and assistants" subtitle={`${rows.length} people on ${buses.length} bus${buses.length === 1 ? "" : "es"}. Licence expiry is checked every day.`} />
      <div className={feeStyles.tiles}>
        <StatCard label="Drivers" value={String(drivers.length)} />
        <StatCard label="Assistants" value={String(rows.length - drivers.length)} />
        <StatCard label="Licences valid" value={String(drivers.filter((d) => d.licence.kind === "valid").length)} delta={`Of ${drivers.length} drivers`} />
        <StatCard
          label="Expiring or expired"
          value={String(drivers.filter((d) => d.licence.kind === "expiring" || d.licence.kind === "expired").length)}
          delta="Within 30 days"
          deltaTone="danger"
        />
      </div>
      <Table
        caption="Drivers and assistants"
        columns={[
          { key: "name", header: "Name" },
          { key: "role", header: "Role" },
          { key: "phone", header: "Phone" },
          { key: "licenceExpiresOn", header: "Licence expiry" },
          { key: "plate", header: "Bus" },
          { key: "licence", header: "Status" },
          ...(manages ? [{ key: "edit" as const, header: "", width: 80 }] : []),
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        render={{
          name: (r) => <strong>{r.name}</strong>,
          role: (r) => (r.role === "driver" ? "Driver" : "Assistant"),
          phone: (r) => r.phone || "–",
          licenceExpiresOn: (r) => (r.role === "driver" ? dayOrDash(r.licenceExpiresOn) : "Not needed"),
          plate: (r) => r.plate ?? "–",
          licence: (r) => <LicenceChip state={r.licence} role={r.role} />,
          edit: (r) => (
            <Link className={feeStyles.link} href={`/transport/crew?edit=${r.id}`}>
              Edit
            </Link>
          ),
        }}
        empty="No drivers or assistants yet."
      />
      {manages && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>{editing ? `Edit ${editing.name}` : "Add a person"}</h2>
          {!editing && candidates.length === 0 ? (
            <p className={styles.cardText}>
              Drivers and assistants come from staff records. Add them in Staff → Add staff with the kind &quot;Drivers and support&quot;, then add them here.
            </p>
          ) : (
            <ActionForm key={editing?.id ?? "new"} action={saveCrewAction} submitLabel={editing ? "Save" : "Add person"} variant="secondary">
              {editing ? (
                <input type="hidden" name="id" value={editing.id} />
              ) : (
                <Select label="Staff member" name="staffId" placeholder="Choose a person" options={candidates.map((c) => ({ value: c.id, label: c.name }))} required />
              )}
              <div className={styles.fieldGrid}>
                <Select
                  label="Role"
                  name="role"
                  defaultValue={editing?.role ?? "driver"}
                  options={[
                    { value: "driver", label: "Driver" },
                    { value: "assistant", label: "Assistant" },
                  ]}
                />
                <Input label="Licence expiry (drivers)" name="licenceExpiresOn" type="date" defaultValue={editing?.licenceExpiresOn ?? ""} />
                <Select label="Bus" name="vehicleId" defaultValue={editing?.vehicleId ?? ""} options={busOptions} />
              </div>
            </ActionForm>
          )}
        </section>
      )}
    </div>
  );
}
