// /results/schemes — how each school level scores and grades (Figma A07.4). One scheme per
// level (owner's choice). Layout and "Applies to" by class come with report cards (S8).
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { componentsLabel, isRubricLevel, listSchemes, type Scheme } from "@/features/results/schemes";
import { levelLabel } from "@/features/setup/levels";

export const metadata: Metadata = { title: "Report schemes · Edupilot" };

export default async function SchemesPage({ searchParams }: PageProps<"/results/schemes">) {
  const actor = await requirePermission("school.manage");
  const params = await searchParams;
  const schemes = await listSchemes(actor);
  return (
    <div className={styles.page}>
      <PageHeader title="Report schemes" subtitle="How each level scores and grades results." />
      {typeof params.saved === "string" && <AlertBanner tone="success" title={`${levelLabel(params.saved)} scheme saved`} />}
      <AlertBanner title="Changes apply from the next term">
        Each term keeps a copy of the scheme it used once scores are entered, so past results never change.
      </AlertBanner>
      <Table<Scheme, "name" | "type" | "parts" | "max" | "state" | "action">
        caption="Report schemes"
        columns={[
          { key: "name", header: "Scheme" },
          { key: "type", header: "Type", width: 170 },
          { key: "parts", header: "Components", width: 200 },
          { key: "max", header: "Max", width: 80 },
          { key: "state", header: "Status", width: 120 },
          { key: "action", header: "", width: 80 },
        ]}
        rows={schemes}
        rowKey={(s) => s.level}
        render={{
          name: (s) => <strong>{levelLabel(s.level)} scheme</strong>,
          type: (s) => (isRubricLevel(s.level) ? "Descriptive" : "Scores and grades"),
          parts: (s) => (isRubricLevel(s.level) ? "Teacher observations" : componentsLabel(s.components)),
          max: (s) => (isRubricLevel(s.level) ? "None" : "100"),
          state: (s) => <StatusChip tone={s.stored ? "success" : "neutral"}>{s.stored ? "Custom" : "Default"}</StatusChip>,
          action: (s) => <Link href={isRubricLevel(s.level) ? "/setup/grading" : `/results/schemes/${s.level}`}>Edit</Link>,
        }}
      />
      <p className={styles.muted}>Early years uses the rubric levels in School setup → Grading. Default schemes use the school&apos;s grade bands.</p>
    </div>
  );
}
