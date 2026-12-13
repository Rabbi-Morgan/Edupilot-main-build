// /results/schemes/[level] — edit one level's scheme (Figma A07.5 components, A07.6 grade bands)
// and, from S8, which report card it prints (layout and subject groups; no Figma frame).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requirePermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { getReportSettings, layoutsFor } from "@/features/reports/layouts";
import { ReportSettingsForm } from "@/features/reports/ui/ReportSettingsForm";
import { getScheme, isRubricLevel } from "@/features/results/schemes";
import { SchemeForm } from "@/features/results/ui/SchemeForm";
import { isLevel, levelLabel } from "@/features/setup/levels";

export const metadata: Metadata = { title: "Report scheme · Edupilot" };

export default async function SchemePage({ params, searchParams }: PageProps<"/results/schemes/[level]">) {
  const actor = await requirePermission("school.manage");
  const { level } = await params;
  if (!isLevel(level)) redirect("/results/schemes");
  if (isRubricLevel(level)) redirect("/setup/grading");
  const scheme = await getScheme(actor, level);
  const report = await getReportSettings(actor, level);
  const { saved } = await searchParams;
  return (
    <div className={styles.page}>
      <PageHeader title={`${levelLabel(level)} scheme`} subtitle={`All ${levelLabel(level).toLowerCase()} classes · Scores and grades`}>
        <Link href="/results/schemes">← Report schemes</Link>
      </PageHeader>
      {saved === "report" && <AlertBanner tone="success" title="Report card saved" />}
      <SchemeForm level={level} components={scheme.components} bands={scheme.bands} passMark={scheme.passMark} />
      <ReportSettingsForm level={level} layout={report.layout} layouts={layoutsFor(actor)} subjects={report.subjects} />
    </div>
  );
}
