// /data/import — Import past results (S17, Figma A18.3 and A18.5).
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { ImportHistory } from "@/features/history/ui/ImportHistory";

export const metadata: Metadata = { title: "Import past results · Edupilot" };

export default async function ImportPastResultsPage() {
  await requirePermission("data.import");
  return <ImportHistory />;
}
