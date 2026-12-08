// /calendar/approval — events waiting for management or the Head of School before parents
// see them (plan S5). Figma A13 lists "Approval" in the menu but has no frame (DESIGN-GAPS).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requireActor } from "@/features/auth/current-user";
import { listPending } from "@/features/calendar/events";
import { ApprovalQueue } from "@/features/calendar/ui/ApprovalQueue";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";

export const metadata: Metadata = { title: "Calendar approval · Edupilot" };

export default async function ApprovalPage() {
  const actor = await requireActor();
  // Approvers act here; people who add events can see what is still waiting.
  if (!can(actor, "calendar.approve") && !can(actor, "calendar.manage")) redirect("/no-access");
  const pending = await listPending(actor);
  return (
    <div className={styles.page}>
      <PageHeader
        title="Approval"
        subtitle={`${pending.length === 1 ? "1 event waits" : `${pending.length} events wait`} for approval. Parents see an event only once it is approved.`}
      />
      <ApprovalQueue events={pending} canApprove={can(actor, "calendar.approve")} />
    </div>
  );
}
