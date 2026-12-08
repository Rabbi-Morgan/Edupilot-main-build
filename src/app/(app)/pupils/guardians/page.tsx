// /pupils/guardians — "Guardians" (sidebar item in Figma A05.1; no frame of its own,
// docs/DESIGN-GAPS.md). Every guardian with their family and children. Edit a guardian
// from any of their children's pages.
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { listFamilies } from "@/features/pupils/families";
import styles from "@/features/pupils/ui/people.module.css";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Guardians · Edupilot" };

export default async function GuardiansPage({ searchParams }: PageProps<"/pupils/guardians">) {
  const actor = await requirePermission("pupils.view");
  const q = (await searchParams).q;
  const search = typeof q === "string" ? q : "";
  const families = await listFamilies(actor, { search });
  const rows = families
    .flatMap((f) => f.guardians.map((g) => ({ ...g, family: f.name, children: f.children })))
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .slice(0, 300);

  return (
    <div className={styles.page}>
      <PageHeader title="Guardians" subtitle="Parents and other adults linked to pupils, by family." />
      <form className={styles.search} role="search">
        <Input label="Search guardians" name="q" placeholder="Name, phone or child" defaultValue={search} />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <Table
        caption="Guardians"
        columns={[
          { key: "fullName", header: "Guardian" },
          { key: "phone", header: "Phone" },
          { key: "family", header: "Family" },
          { key: "children", header: "Children" },
        ]}
        rows={rows}
        rowKey={(g) => g.id}
        render={{
          fullName: (g) => (
            <span>
              <span className={styles.personName}>{g.fullName}</span>{" "}
              {g.isPrimary && <StatusChip tone="brand">Primary</StatusChip>}
              <br />
              <span className={styles.personMeta}>{g.relationship || "Guardian"}{g.email ? ` · ${g.email}` : ""}</span>
            </span>
          ),
          phone: (g) => formatPhone(g.phone),
          children: (g) => (
            <span className={styles.chips}>
              {g.children.map((c) => (
                <Link key={c.id} href={`/pupils/${c.id}`} className={styles.personName}>
                  {c.name}
                </Link>
              ))}
            </span>
          ),
        }}
        empty={search ? "No guardians match." : "No guardians yet."}
      />
    </div>
  );
}
