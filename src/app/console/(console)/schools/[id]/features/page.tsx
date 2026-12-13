// /console/schools/[id]/features — Figma P01.8 Feature switches (2175:2214). Support sees them
// but cannot change them.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSchool } from "@/features/platform/schools";
import { requireOwner } from "@/features/platform/session";
import { FeaturesForm } from "@/features/platform/ui/FeaturesForm";
import { FEATURES } from "@/features/school-features/rules";

export const metadata: Metadata = { title: "Feature switches · Platform Console" };
export const dynamic = "force-dynamic";

export default async function FeatureSwitchesPage({ params }: PageProps<"/console/schools/[id]/features">) {
  const owner = await requireOwner();
  const school = await getSchool(owner, (await params).id);
  if (!school) notFound();
  return <FeaturesForm schoolId={school.id} schoolName={school.name} features={school.features} list={FEATURES} canChange={owner.role === "owner"} />;
}
