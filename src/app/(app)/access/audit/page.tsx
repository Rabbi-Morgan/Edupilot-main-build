// /access/audit — Figma A04.3 Audit log (2040:683). Who did what, to which record, from
// where, and whether it was allowed. Filter chips: Last 7 days / All actions / Sign-ins /
// Changes / Exports. The log can only be read here; nothing in the app can edit it.
// "Export log" is not built yet (docs/BACKLOG.md).
import type { Metadata } from "next";
import { Button } from "@/components/Button/Button";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { Input } from "@/components/Input/Input";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { listAudit, type AuditKind, type AuditRange } from "@/features/audit/list";
import { requirePermission } from "@/features/auth/current-user";
import { AccessHeader } from "@/features/users/ui/AccessHeader";
import styles from "@/features/users/ui/access.module.css";
import { formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Audit log · Edupilot" };

const KINDS: { kind: AuditKind; label: string }[] = [
  { kind: "all", label: "All actions" },
  { kind: "sign-ins", label: "Sign-ins" },
  { kind: "changes", label: "Changes" },
  { kind: "exports", label: "Exports" },
];

export default async function AuditPage({ searchParams }: PageProps<"/access/audit">) {
  const actor = await requirePermission("audit.view");
  const params = await searchParams;
  const kind = KINDS.find((k) => k.kind === params.kind)?.kind ?? "all";
  const range: AuditRange = params.range === "all" ? "all" : "7d";
  const search = typeof params.q === "string" ? params.q : "";

  const entries = await listAudit(actor, { kind, range, search });

  const href = (next: { kind?: AuditKind; range?: AuditRange }) => {
    const query = new URLSearchParams();
    const k = next.kind ?? kind;
    const r = next.range ?? range;
    if (k !== "all") query.set("kind", k);
    if (r !== "7d") query.set("range", r);
    if (search) query.set("q", search);
    const text = query.toString();
    return text ? `/access/audit?${text}` : "/access/audit";
  };

  return (
    <div className={styles.page}>
      <AccessHeader actor={actor} current="audit" />

      <div className={styles.toolbar}>
        <FilterChips
          label="Filter the audit log"
          items={[
            range === "7d"
              ? { href: href({ range: "all" }), label: "Last 7 days", active: true }
              : { href: href({ range: "7d" }), label: "All time", active: true },
            ...KINDS.map((k) => ({ href: href({ kind: k.kind }), label: k.label, active: k.kind === kind })),
          ]}
        />
        <form className={styles.search} role="search">
          <Input
            label="Search"
            name="q"
            type="search"
            defaultValue={search}
            placeholder="Search by person or record"
          />
          {kind !== "all" && <input type="hidden" name="kind" value={kind} />}
          {range !== "7d" && <input type="hidden" name="range" value={range} />}
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
      </div>

      <Table
        caption="Audit log"
        columns={[
          { key: "createdAt", header: "When", width: 170 },
          { key: "actorName", header: "Who", width: 180 },
          { key: "summary", header: "Action" },
          { key: "recordLabel", header: "Record", width: 200 },
          { key: "source", header: "Where", width: 130 },
          { key: "result", header: "Result", width: 110 },
        ]}
        rows={entries}
        rowKey={(e) => e.id}
        empty="Nothing recorded for this filter."
        render={{
          createdAt: (e) => formatWhen(e.createdAt),
          recordLabel: (e) => e.recordLabel ?? "—",
          result: (e) =>
            e.result === "done" ? (
              <StatusChip tone="success">Done</StatusChip>
            ) : (
              <StatusChip tone="danger">Blocked</StatusChip>
            ),
        }}
      />
      <p className={styles.count}>
        {range === "7d" ? "Last 7 days" : "All time"} · newest first · up to 100 entries
      </p>
    </div>
  );
}
