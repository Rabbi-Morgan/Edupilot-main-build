// /access/support — Support access for the school's Administrator (S24, the school side of Figma
// P03; no frame of its own, DESIGN-GAPS). Edupilot support sees nothing until this is granted,
// only the scope asked for, and only until it ends by itself. Every page they open is listed.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { scopeLabel, SUPPORT_STATE_LABEL, timeLeft, type SupportState } from "@/features/platform/support-rules";
import { decideSupportAction } from "@/features/support-access/actions";
import { listSupportRequests } from "@/features/support-access/service";
import styles from "@/features/users/ui/access.module.css";
import { formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Support access · Edupilot" };

const TONE: Record<SupportState, ChipTone> = { requested: "info", open: "warning", ended: "neutral", declined: "neutral", cancelled: "neutral" };

export default async function SupportAccessPage() {
  const actor = await requirePermission("users.manage");
  const now = new Date();
  const { grants, views } = await listSupportRequests(actor, now);
  return (
    <div className={styles.page}>
      <PageHeader title="Support access" subtitle="Edupilot support can see nothing in your school unless you grant it here." />
      <AlertBanner title="You decide, and it ends by itself">
        A grant shows support one read-only list for the hours they asked. You can end it at any time. Every page they open is listed below.
      </AlertBanner>
      <Table
        caption="Support requests"
        columns={[
          { key: "requestedByName", header: "Asked by" },
          { key: "reason", header: "Reason" },
          { key: "scope", header: "Scope" },
          { key: "hours", header: "For" },
          { key: "state", header: "Status" },
          { key: "act", header: "" },
        ]}
        rows={grants.map((g) => ({ ...g, act: "" }))}
        rowKey={(g) => g.id}
        render={{
          requestedByName: (g) => (
            <>
              <strong>{g.requestedByName}</strong>
              <br />
              <span className={styles.personEmail}>{formatWhen(g.requestedAt)}</span>
            </>
          ),
          scope: (g) => scopeLabel(g.scope),
          hours: (g) => (g.state === "open" && g.endsAt ? `Ends ${timeLeft(g.endsAt, now).toLowerCase()}` : `${g.hours} h`),
          state: (g) => <StatusChip tone={TONE[g.state]}>{SUPPORT_STATE_LABEL[g.state]}</StatusChip>,
          act: (g) =>
            g.state === "requested" ? (
              <div className={styles.rowActions}>
                <ActionForm action={decideSupportAction} submitLabel="Grant" pendingLabel="Granting…">
                  <input type="hidden" name="grantId" value={g.id} />
                  <input type="hidden" name="kind" value="grant" />
                </ActionForm>
                <ActionForm action={decideSupportAction} submitLabel="Decline" variant="secondary">
                  <input type="hidden" name="grantId" value={g.id} />
                  <input type="hidden" name="kind" value="decline" />
                </ActionForm>
              </div>
            ) : g.state === "open" ? (
              <ActionForm action={decideSupportAction} submitLabel="End now" variant="danger">
                <input type="hidden" name="grantId" value={g.id} />
                <input type="hidden" name="kind" value="end" />
              </ActionForm>
            ) : null,
        }}
        empty="No requests from Edupilot support."
      />
      <h2 className={styles.cardTitle}>What support viewed</h2>
      <Table
        caption="What support viewed"
        columns={[
          { key: "viewedAt", header: "When" },
          { key: "ownerName", header: "Who" },
          { key: "page", header: "Page" },
        ]}
        rows={views}
        rowKey={(v) => v.id}
        render={{ viewedAt: (v) => formatWhen(v.viewedAt) }}
        empty="Support has not opened anything."
      />
    </div>
  );
}
