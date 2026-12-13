// /console/schools/[id]/status — Figma P01.7 Change status (2175:2033).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSchool, STATUS_LABEL } from "@/features/platform/schools";
import { requireOwner } from "@/features/platform/session";
import { StatusForm } from "@/features/platform/ui/StatusForm";
import { ViewOnly } from "@/features/platform/ui/ViewOnly";

export const metadata: Metadata = { title: "Change status · Platform Console" };

export default async function ChangeStatusPage({ params }: PageProps<"/console/schools/[id]/status">) {
  const owner = await requireOwner();
  if (owner.role !== "owner") return <ViewOnly title="Change status" />;
  const school = await getSchool(owner, (await params).id);
  if (!school) notFound();
  return (
    <StatusForm
      schoolId={school.id}
      schoolName={school.name}
      current={school.status}
      currentLabel={STATUS_LABEL[school.status]}
      graceEndsOn={school.graceEndsOn}
    />
  );
}
