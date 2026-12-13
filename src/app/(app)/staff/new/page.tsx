// /staff/new — Add staff (Figma A19.2). Pay is entered by the Accountant (S23 payroll).
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { linkableUsers, previewStaffNumber, signInRoles } from "@/features/staff/service";
import { StaffForm } from "@/features/staff/ui/StaffForm";

export const metadata: Metadata = { title: "Add staff · Edupilot" };

export default async function AddStaffPage() {
  const actor = await requirePermission("staff.manage");
  const [users, roles, next] = await Promise.all([linkableUsers(actor, null), signInRoles(actor), previewStaffNumber(actor)]);
  return <StaffForm users={users} roles={roles} nextStaffNumber={next} />;
}
