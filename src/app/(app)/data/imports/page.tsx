// /data/imports — Import history (S17, Figma A18.6): every import, who ran it, what was
// accepted, and Undo. Undo removes the batch's results; the record stays, marked Undone.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { undoHistoryAction } from "@/features/history/actions";
import { listImports } from "@/features/history/service";
import styles from "@/features/pupils/ui/people.module.css";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Import history · Edupilot" };

export default async function ImportHistoryPage() {
  const actor = await requirePermission("data.import");
  const imports = await listImports(actor);
  return (
    <div className={styles.page}>
      <PageHeader
        title="Import history"
        subtitle="Every import, who ran it and what was accepted."
        actions={<ButtonLink href="/data/import">Import past results</ButtonLink>}
      />
      {imports.length === 0 ? (
        <section className={styles.card}>
          <p className={styles.cardText}>No imports yet.</p>
        </section>
      ) : (
        <Table
          caption="Imports"
          columns={[
            { key: "fileName", header: "File" },
            { key: "kind", header: "Type" },
            { key: "runBy", header: "Run by" },
            { key: "runAt", header: "When" },
            { key: "accepted", header: "Accepted" },
            { key: "rejected", header: "Rejected" },
            { key: "status", header: "Status" },
            { key: "actions", header: "" },
          ]}
          rows={imports}
          rowKey={(r) => r.id}
          render={{
            fileName: (r) => (
              <a href={`/data/imports/${r.id}/file`} download>
                {r.fileName}
              </a>
            ),
            kind: () => "Past results",
            runBy: (r) => r.runBy ?? "—",
            runAt: (r) => formatDateTime(r.runAt),
            accepted: (r) => r.accepted.toLocaleString("en-GB"),
            status: (r) => (r.status === "undone" ? <StatusChip tone="neutral">Undone</StatusChip> : <StatusChip tone="success">Committed</StatusChip>),
            actions: (r) =>
              r.status === "committed" ? (
                <ActionForm action={undoHistoryAction} submitLabel="Undo" pendingLabel="Undoing…" variant="secondary">
                  <input type="hidden" name="batchId" value={r.id} />
                </ActionForm>
              ) : null,
          }}
        />
      )}
      <p className={styles.muted}>Imports are kept in the audit log with the name of the person who ran them.</p>
    </div>
  );
}
