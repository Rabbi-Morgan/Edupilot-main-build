// /console/schools/new — Figma P01.1 to P01.5 Add school: four steps, then Review and create.
import { getEnv } from "@/config/env";
import type { Metadata } from "next";
import { LEVELS, LICENCE_KINDS } from "@/features/platform/schools";
import { requireOwner } from "@/features/platform/session";
import { AddSchoolForm } from "@/features/platform/ui/AddSchoolForm";
import { ViewOnly } from "@/features/platform/ui/ViewOnly";

export const metadata: Metadata = { title: "Add school · Platform Console" };

export default async function AddSchoolPage() {
  const owner = await requireOwner();
  if (owner.role !== "owner") return <ViewOnly title="Add school" />;
  return <AddSchoolForm levels={LEVELS} licenceKinds={[...LICENCE_KINDS]} templateHref="/console/schools/new/template" rootDomain={getEnv().ROOT_DOMAIN} />;
}
