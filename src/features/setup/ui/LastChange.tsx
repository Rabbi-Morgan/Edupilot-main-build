// "Last changed by … · Today, 14:02" footer for a setup page, or nothing if never changed.
import { AuditFooter } from "@/components/AuditFooter/AuditFooter";
import { formatWhen } from "@/lib/format";

export function LastChange({ change }: { change: { actorName: string; createdAt: Date } | null }) {
  if (!change) return null;
  return (
    <AuditFooter>
      Last changed by {change.actorName} · {formatWhen(change.createdAt)}
    </AuditFooter>
  );
}
