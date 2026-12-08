// /setup/grading — the school's default grade bands and early-years rubric scale.
// No Figma frame for grading inside School setup: the tables copy A07.6 (2120:1490) and
// A07.20 (2124:2402) (docs/DESIGN-GAPS.md). S7's per-level schemes start as copies.
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { getGrading } from "@/features/setup/grading";
import { lastChange } from "@/features/setup/last-change";
import { GradeBands } from "@/features/setup/ui/GradeBands";
import { LastChange } from "@/features/setup/ui/LastChange";
import { RubricLevels } from "@/features/setup/ui/RubricLevels";
import { SetupHeader } from "@/features/setup/ui/SetupHeader";
import styles from "@/features/setup/ui/setup.module.css";

export const metadata: Metadata = { title: "Grading · Edupilot" };

export default async function GradingPage() {
  const actor = await requirePermission("school.manage");
  const [grading, change] = await Promise.all([getGrading(actor), lastChange(actor, ["grading"])]);
  // Keys change after a save, so the editors start again from what was saved.
  return (
    <div className={styles.page}>
      <SetupHeader current="grading" />
      <GradeBands key={JSON.stringify(grading.bands)} bands={grading.bands} />
      <RubricLevels key={JSON.stringify(grading.rubric)} levels={grading.rubric} />
      <LastChange change={change} />
    </div>
  );
}
