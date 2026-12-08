// /pupils/<id>/edit — Figma A05.5 Edit pupil with photo (desktop 2136:721, mobile 2136:1103).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePermission } from "@/features/auth/current-user";
import { getPupil, listArmChoices } from "@/features/pupils/pupils";
import { PupilForm } from "@/features/pupils/ui/PupilForm";

export const metadata: Metadata = { title: "Edit pupil · Edupilot" };

export default async function EditPupilPage({ params }: PageProps<"/pupils/[id]/edit">) {
  const actor = await requirePermission("pupils.edit");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [pupil, arms] = await Promise.all([getPupil(actor, id), listArmChoices(actor)]);
  if (!pupil) notFound();
  return (
    <PupilForm
      arms={arms}
      existing={{
        id: pupil.id,
        firstName: pupil.firstName,
        lastName: pupil.lastName,
        dateOfBirth: pupil.dateOfBirth,
        gender: pupil.gender,
        classArmId: pupil.classArmId,
        admissionDate: pupil.admissionDate,
        homeAddress: pupil.homeAddress,
        admissionNumber: pupil.admissionNumber,
        photoUrl: pupil.hasPhoto ? `/pupils/${pupil.id}/photo?v=${pupil.photoUpdatedAt?.getTime() ?? 0}` : null,
      }}
    />
  );
}
