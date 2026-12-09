// /notices — important notices sent to parents (Figma A14 Notices → Broadcast). The list of sent
// broadcasts with how many messages went out; "New broadcast" for "Send important notices".
// Two-way Messages (A14.d1) are not in the plan (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { listBroadcasts, mayOpenNotices } from "@/features/notices/broadcasts";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Notices · Edupilot" };

export default async function NoticesPage({ searchParams }: PageProps<"/notices">) {
  const actor = await requireActor();
  if (!mayOpenNotices(actor)) redirect("/no-access");
  const { sent } = await searchParams;
  const rows = await listBroadcasts(actor);
  return (
    <div className={styles.page}>
      <PageHeader
        title="Notices"
        subtitle="Important notices sent to parents."
        actions={can(actor, "notices.send") ? <ButtonLink href="/notices/new">New broadcast</ButtonLink> : undefined}
      />
      {typeof sent === "string" && <AlertBanner tone="success" title={`Notice sent to ${sent} parents`}>Each message and its result is in Queue and log.</AlertBanner>}
      <Table
        caption="Sent notices"
        columns={[
          { key: "title", header: "Title" },
          { key: "audience", header: "Sent to" },
          { key: "channels", header: "Channels" },
          { key: "result", header: "Result" },
          { key: "sentBy", header: "Sent by" },
          { key: "date", header: "Date" },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        render={{
          title: (r) => <strong>{r.title}</strong>,
          result: (r) =>
            r.failed > 0 ? (
              <StatusChip tone="danger">{`${r.sent} of ${r.total} sent · ${r.failed} failed`}</StatusChip>
            ) : r.waiting > 0 ? (
              <StatusChip tone="info">{`${r.sent} of ${r.total} sent`}</StatusChip>
            ) : (
              <StatusChip tone="success">{`${r.sent} sent`}</StatusChip>
            ),
          date: (r) => formatDateTime(r.createdAt),
        }}
        empty="No notices sent yet."
      />
    </div>
  );
}
