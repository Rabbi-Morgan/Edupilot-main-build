// /pupils/new — Figma A05.4 Add pupil with photo (desktop 2136:476, mobile 2136:971).
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { listArmChoices, previewNextSchoolId } from "@/features/pupils/pupils";
import { PupilForm } from "@/features/pupils/ui/PupilForm";

export const metadata: Metadata = { title: "Add pupil · Edupilot" };

export default async function AddPupilPage() {
  const actor = await requirePermission("pupils.edit");
  const [arms, nextSchoolId] = await Promise.all([listArmChoices(actor), previewNextSchoolId(actor)]);
  return <PupilForm arms={arms} nextSchoolId={nextSchoolId} />;
}
