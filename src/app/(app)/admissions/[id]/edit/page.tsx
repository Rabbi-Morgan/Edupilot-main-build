// /admissions/[id]/edit — correct an open application's details.
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getApplication } from "@/features/admissions/applications";
import { ApplicationForm } from "@/features/admissions/ui/ApplicationForm";
import { requirePermission } from "@/features/auth/current-user";
import { listClasses } from "@/features/setup/classes";

export const metadata: Metadata = { title: "Edit application · Edupilot" };

export default async function EditApplicationPage({ params }: PageProps<"/admissions/[id]/edit">) {
  const actor = await requirePermission("admissions.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [application, classes] = await Promise.all([getApplication(actor, id), listClasses(actor)]);
  if (!application) notFound();
  if (application.status === "admitted") redirect(`/admissions/${id}`);
  return <ApplicationForm classes={classes} existing={application} />;
}
