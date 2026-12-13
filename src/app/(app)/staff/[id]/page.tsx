// /staff/<id> — edit one staff record: the Add staff form (Figma A19.2) with the Staff ID and
// photo. A19.3 Staff profile is not built (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePermission } from "@/features/auth/current-user";
import { LastChange } from "@/features/setup/ui/LastChange";
import { lastChangeOf } from "@/features/pupils/last-change";
import { getStaff, linkableUsers } from "@/features/staff/service";
import { StaffForm } from "@/features/staff/ui/StaffForm";

export const metadata: Metadata = { title: "Staff · Edupilot" };

export default async function EditStaffPage({ params }: PageProps<"/staff/[id]">) {
  const actor = await requirePermission("staff.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const member = await getStaff(actor, id);
  if (!member) notFound();
  const [users, change] = await Promise.all([linkableUsers(actor, id), lastChangeOf(actor, "staff", id)]);
  return (
    <>
      <StaffForm existing={member} users={users} />
      <div style={{ marginTop: 16 }}>
        <LastChange change={change} />
      </div>
    </>
  );
}
