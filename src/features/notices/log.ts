// Notices → Queue and log (role matrix A14 "Queue and log … failures listed"). Every message the
// school sent or will send, newest first, with its result. A failed one can be tried again.
// Who: "See the message log" (Administrator, Director, Administration).
import { and, count, desc, eq, type SQL } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { messages, pupils } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { isNotificationType, NOTIFICATION_TYPES } from "@/features/setup/notification-types";
import { InputError } from "@/lib/input-error";
import { CHANNEL_LABELS } from "./channels";
import { deliverDue } from "./queue";

export const LOG_TABS = [
  { key: "all", label: "All" },
  { key: "failed", label: "Failed" },
  { key: "waiting", label: "Waiting" },
  { key: "sent", label: "Sent" },
] as const;
export type LogTab = (typeof LOG_TABS)[number]["key"];

export function typeLabel(type: string): string {
  return NOTIFICATION_TYPES.find((t) => t.key === type)?.label ?? type;
}

export async function listMessages(actor: Actor, filter: { tab: string; type: string }, db: Db = getDb()) {
  assertCan(actor, "messages.view");
  const tab: LogTab = LOG_TABS.some((t) => t.key === filter.tab) ? (filter.tab as LogTab) : "all";
  const type = isNotificationType(filter.type) ? filter.type : "";
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const byStatus = await tx.select({ status: messages.status, n: count() }).from(messages).groupBy(messages.status);
      const n = (s: string) => byStatus.find((r) => r.status === s)?.n ?? 0;
      const where: SQL[] = [];
      if (type) where.push(eq(messages.type, type));
      if (tab === "failed") where.push(eq(messages.status, "failed"));
      if (tab === "sent") where.push(eq(messages.status, "sent"));
      if (tab === "waiting") where.push(eq(messages.status, "queued"));
      const rows = await tx
        .select({ m: messages, firstName: pupils.firstName, lastName: pupils.lastName })
        .from(messages)
        .leftJoin(pupils, eq(pupils.id, messages.pupilId))
        .where(and(...where))
        .orderBy(desc(messages.createdAt))
        .limit(300);
      return {
        tab,
        type,
        counts: { all: byStatus.reduce((s, r) => s + r.n, 0), failed: n("failed"), waiting: n("queued") + n("sending"), sent: n("sent") },
        rows: rows.map(({ m, firstName, lastName }) => ({
          id: m.id,
          createdAt: m.createdAt,
          sentAt: m.sentAt,
          type: typeLabel(m.type),
          channel: CHANNEL_LABELS[m.channel],
          to: m.recipientName ? `${m.recipientName} · ${m.recipient}` : m.recipient,
          about: firstName ? `${firstName} ${lastName}` : m.subject,
          status: m.status,
          retrying: m.status === "queued" && m.attempts > 0,
          attempts: m.attempts,
          error: m.lastError,
        })),
      };
    },
    db,
  );
}

// Tries a failed message once more, now.
export async function retryMessage(actor: Actor, id: string, now: Date = new Date(), db: Db = getDb()): Promise<void> {
  assertCan(actor, "messages.view");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx.select().from(messages).where(eq(messages.id, id));
      if (!row) throw new InputError("That message was not found.");
      if (row.status !== "failed") throw new InputError("Only a failed message can be tried again.");
      await tx.update(messages).set({ status: "queued", nextAttemptAt: now }).where(eq(messages.id, id));
      await auditAs(tx, actor, {
        action: "message.retried",
        summary: `Tried a failed ${CHANNEL_LABELS[row.channel]} message to ${row.recipient} again`,
        recordType: "message",
        recordId: id,
        recordLabel: typeLabel(row.type),
        oldValue: { status: "failed", attempts: row.attempts },
      });
    },
    db,
  );
  await deliverDue(actor.schoolId, now, db);
}
