// /pupils/import — Figma A05.3 Import pupils (desktop 2042:524, mobile 2049:2067).
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { ImportPupils } from "@/features/pupils/ui/ImportPupils";

export const metadata: Metadata = { title: "Import pupils · Edupilot" };

export default async function ImportPupilsPage() {
  await requirePermission("pupils.edit");
  return <ImportPupils />;
}
