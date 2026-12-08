// /staff/new — Add staff (Figma A19.2, without pay fields).
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { linkableUsers } from "@/features/staff/service";
import { StaffForm } from "@/features/staff/ui/StaffForm";

export const metadata: Metadata = { title: "Add staff · Edupilot" };

export default async function AddStaffPage() {
  const actor = await requirePermission("staff.manage");
  return <StaffForm users={await linkableUsers(actor, null)} />;
}
