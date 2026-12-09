// /notices/log — Queue and log (role matrix A14): every message, newest first, with its result.
// Failed ones can be tried again. No Figma frame (docs/DESIGN-GAPS.md): the A06.8 message log
// table with tabs. Needs "See the message log".
import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Table } from "@/components/Table/Table";
import { Tabs } from "@/components/Tabs/Tabs";
import { requirePermission } from "@/features/auth/current-user";
import { listMessages, LOG_TABS } from "@/features/notices/log";
import { MessageStatus } from "@/features/notices/ui/MessageStatus";
import { RetryButton } from "@/features/notices/ui/RetryButton";
import own from "@/features/notices/ui/notices.module.css";
import styles from "@/features/pupils/ui/people.module.css";
import { NOTIFICATION_TYPES } from "@/features/setup/notification-types";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Queue and log · Edupilot" };

export default async function MessageLogPage({ searchParams }: PageProps<"/notices/log">) {
  const actor = await requirePermission("messages.view");
  const params = await searchParams;
  const data = await listMessages(actor, { tab: typeof params.tab === "string" ? params.tab : "all", type: typeof params.type === "string" ? params.type : "" });
  const link = (tab: string, type: string) => `/notices/log?tab=${tab}${type ? `&type=${type}` : ""}`;
  return (
    <div className={styles.page}>
      <PageHeader title="Queue and log" subtitle="Every message the school sends, and what happened to it. Failed sends are retried after 5, 15 and 60 minutes." />
      <Tabs
        label="Messages"
        items={LOG_TABS.map((t) => ({ href: link(t.key, data.type), label: `${t.label} (${data.counts[t.key]})`, active: data.tab === t.key }))}
      />
      <Tabs
        label="Message type"
        items={[{ key: "", label: "All types" }, ...NOTIFICATION_TYPES].map((t) => ({ href: link(data.tab, t.key), label: t.label, active: data.type === t.key }))}
      />
      <Table
        caption="Messages"
        columns={[
          { key: "time", header: "Time" },
          { key: "type", header: "Type" },
          { key: "about", header: "About" },
          { key: "to", header: "To" },
          { key: "channel", header: "Channel" },
          { key: "result", header: "Result" },
          { key: "actions", header: "", width: 130 },
        ]}
        rows={data.rows}
        rowKey={(r) => r.id}
        render={{
          time: (r) => formatDateTime(r.sentAt ?? r.createdAt),
          result: (r) => (
            <div>
              <MessageStatus status={r.status} retrying={r.retrying} />
              {r.error && <p className={own.small}>{r.error}</p>}
            </div>
          ),
          actions: (r) => (r.status === "failed" ? <RetryButton id={r.id} /> : null),
        }}
        empty="No messages here."
      />
    </div>
  );
}
