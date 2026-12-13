// /console/schools/new — Figma P01.2 Add school (2071:131): steps 1 School and 3 Administrator.
import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requireOwner } from "@/features/platform/session";
import { AddSchoolForm } from "@/features/platform/ui/AddSchoolForm";
import styles from "@/features/platform/ui/console.module.css";

export const metadata: Metadata = { title: "Add school · Platform Console" };

const STEPS = [
  { label: "1 School", on: true },
  { label: "2 Licence (later)", on: false },
  { label: "3 Administrator", on: true },
  { label: "4 Import data (later)", on: false },
];

export default async function AddSchoolPage() {
  await requireOwner();
  return (
    <div className={styles.page}>
      <PageHeader title="Add school" subtitle="The school, and the Administrator who sets it up.">
        <ol className={styles.steps} aria-label="Steps">
          {STEPS.map((s) => (
            <li key={s.label} className={`${styles.step} ${s.on ? styles.stepOn : ""}`}>{s.label}</li>
          ))}
        </ol>
      </PageHeader>
      <AddSchoolForm />
    </div>
  );
}
