// /console/schools/import — Figma P01.9 Import schools (2175:2426).
import type { Metadata } from "next";
import { requireOwner } from "@/features/platform/session";
import { ImportSchoolsForm } from "@/features/platform/ui/ImportSchoolsForm";
import { ViewOnly } from "@/features/platform/ui/ViewOnly";

export const metadata: Metadata = { title: "Import schools · Platform Console" };

export default async function ImportSchoolsPage() {
  const owner = await requireOwner();
  if (owner.role !== "owner") return <ViewOnly title="Import schools" />;
  return <ImportSchoolsForm />;
}
