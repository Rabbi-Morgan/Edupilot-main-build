// /admissions/new — registrar direct entry (plan S4). Figma A11.d1 has the "New application"
// button; the form has no frame (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import { ApplicationForm } from "@/features/admissions/ui/ApplicationForm";
import { requirePermission } from "@/features/auth/current-user";
import { listClasses } from "@/features/setup/classes";

export const metadata: Metadata = { title: "New application · Edupilot" };

export default async function NewApplicationPage() {
  const actor = await requirePermission("admissions.manage");
  const classes = await listClasses(actor);
  return <ApplicationForm classes={classes} />;
}
