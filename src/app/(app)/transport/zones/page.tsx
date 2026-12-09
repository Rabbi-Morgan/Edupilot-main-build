// /transport/zones — zones and zone fees (Figma A12.d5 / A12.m5). A zone groups stops; its fee
// per term is billed to every pupil whose stop is in it. The Administrator adds and renames
// zones; Director, Administration and Accountant set the fee and the mid-term rule. The
// Administrator never sees fees (Figma A04: "Administrator never sees fees or revenue"), so fee
// columns and tiles show only to those who set zone fees.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatCard } from "@/components/StatCard/StatCard";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { naira, nairaShort } from "@/features/fees/money";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { seesZones } from "@/features/transport/access";
import {
  saveMidTermRuleAction,
  saveZoneAction,
  saveZoneFeeAction,
} from "@/features/transport/actions";
import { getMidTermRule } from "@/features/transport/fees";
import { busLineName, MID_TERM_RULES } from "@/features/transport/rules";
import { listZones } from "@/features/transport/setup";

export const metadata: Metadata = { title: "Zones and zone fees · Edupilot" };

export default async function ZonesPage({
  searchParams,
}: PageProps<"/transport/zones">) {
  const actor = await requireActor();
  if (!seesZones(actor)) notFound();
  const { edit } = await searchParams;
  const [zones, rule] = await Promise.all([
    listZones(actor),
    getMidTermRule(actor),
  ]);
  const manages = can(actor, "transport.manage");
  const setsFees = can(actor, "transport.fees");
  const editing = zones.find((z) => z.id === edit);
  const highest = zones.reduce<(typeof zones)[number] | null>(
    (top, z) => (!top || z.feePerTerm > top.feePerTerm ? z : top),
    null,
  );
  const ifAllPay = zones.reduce((sum, z) => sum + z.feePerTerm * z.pupils, 0);
  const stops = zones.reduce((sum, z) => sum + z.stops, 0);
  const pupils = zones.reduce((sum, z) => sum + z.pupils, 0);
  const currentRule = MID_TERM_RULES.find((r) => r.value === rule)!;
  return (
    <div className={styles.page}>
      <PageHeader
        title="Zones and zone fees"
        subtitle={`${zones.length} zone${zones.length === 1 ? " groups" : "s group"} the stops. The fee per term goes on each pupil's invoice.`}
      />
      <div className={feeStyles.tiles}>
        <StatCard
          label="Zones"
          value={String(zones.length)}
          delta={`${stops} stops`}
        />
        <StatCard label="Pupils on buses" value={String(pupils)} />
        {setsFees && (
          <StatCard
            label="Highest zone fee"
            value={highest ? naira(highest.feePerTerm) : "–"}
            delta={highest?.name}
          />
        )}
        {setsFees && (
          <StatCard
            label="If all pay"
            value={nairaShort(ifAllPay)}
            delta="Per term"
          />
        )}
      </div>
      {setsFees && (
        <AlertBanner tone="info" title="A new fee applies to new invoices only">
          Invoices already issued keep the old amount. Director, Administration
          and Accountant can change a zone fee.
        </AlertBanner>
      )}
      <Table
        caption="Zones"
        columns={[
          { key: "name", header: "Zone" },
          { key: "stops", header: "Stops" },
          { key: "pupils", header: "Pupils" },
          ...(setsFees
            ? [
                { key: "feePerTerm" as const, header: "Fee per term" },
                { key: "line" as const, header: "Invoice line" },
              ]
            : []),
          ...(manages || setsFees
            ? [{ key: "edit" as const, header: "", width: 80 }]
            : []),
        ]}
        rows={zones}
        rowKey={(z) => z.id}
        render={{
          name: (z) => <strong>{z.name}</strong>,
          feePerTerm: (z) => (z.feePerTerm > 0 ? naira(z.feePerTerm) : "Free"),
          line: (z) => busLineName(z.name),
          edit: (z) => (
            <Link
              className={feeStyles.link}
              href={`/transport/zones?edit=${z.id}`}
            >
              Edit
            </Link>
          ),
        }}
        empty="No zones yet."
      />
      <div className={styles.twoColumns}>
        {(manages || (setsFees && editing)) && (
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>
              {editing ? editing.name : "Add a zone"}
            </h2>
            {manages && (
              <ActionForm
                key={`name-${editing?.id ?? "new"}`}
                action={saveZoneAction}
                submitLabel={editing ? "Rename zone" : "Add zone"}
                variant="secondary"
              >
                {editing && (
                  <input type="hidden" name="id" value={editing.id} />
                )}
                <Input
                  label="Zone name"
                  name="name"
                  defaultValue={editing?.name}
                  placeholder="Zone 2 · Victoria Island"
                  required
                />
              </ActionForm>
            )}
            {setsFees && editing && (
              <ActionForm
                key={`fee-${editing.id}`}
                action={saveZoneFeeAction}
                submitLabel="Save fee"
                variant="secondary"
              >
                <input type="hidden" name="zoneId" value={editing.id} />
                <Input
                  label="Fee per term (₦)"
                  name="fee"
                  inputMode="numeric"
                  defaultValue={String(editing.feePerTerm)}
                  helper="0 makes the zone free: no bus line on the invoice."
                  required
                />
              </ActionForm>
            )}
            {setsFees && !editing && (
              <p className={styles.cardText}>
                Choose Edit on a zone to set its fee.
              </p>
            )}
          </section>
        )}
        {setsFees && (
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Joining mid-term</h2>
            <p className={styles.cardText}>
              {currentRule.label}. {currentRule.help} Nothing is prorated
              automatically: the Accountant enters any charge or credit on
              Mid-term join or leave.
            </p>
            {setsFees && (
              <ActionForm
                action={saveMidTermRuleAction}
                submitLabel="Save rule"
                variant="secondary"
              >
                <Select
                  label="When a pupil joins after the term opens"
                  name="rule"
                  defaultValue={rule}
                  options={MID_TERM_RULES.map((r) => ({
                    value: r.value,
                    label: r.label,
                  }))}
                />
              </ActionForm>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
