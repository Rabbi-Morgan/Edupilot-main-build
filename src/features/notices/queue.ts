// The message queue (plan S10: "message queue with retry and delivery log"). Messages are rows
// in `messages`; enqueue() adds them inside the caller's transaction, deliverDue() sends what is
// due. A failed send is tried again after 5, 15 and 60 minutes, then marked failed. Every try is
// recorded on the row, which is also the delivery log (Notices → Queue and log).
import { and, eq, inArray, lt, lte, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { messages, notificationSettings, type Message, type MessageChannel } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import type { NotificationType } from "@/features/setup/notification-types";
import { CHANNEL_LABELS, openChannels, readProvider } from "./channels";
import { realSender, type Sender } from "./send";

export const MAX_ATTEMPTS = 4;
const RETRY_MINUTES = [5, 15, 60];
const BATCH = 200;
// A row claimed by a run that then crashed is picked up again after this long.
const STUCK_MINUTES = 10;

// When to try again after `attempts` tries have failed; null = give up.
export function retryAt(attempts: number, now: Date): Date | null {
  if (attempts >= MAX_ATTEMPTS) return null;
  const minutes = RETRY_MINUTES[Math.min(attempts - 1, RETRY_MINUTES.length - 1)];
  return new Date(now.getTime() + minutes * 60_000);
}

export type NewMessage = {
  type: NotificationType;
  channel: MessageChannel;
  recipient: string;
  recipientName?: string;
  guardianId?: string | null;
  pupilId?: string | null;
  broadcastId?: string | null;
  subject: string;
  body: string;
  html?: string | null;
  // Same key, same message: queued once only, however often the tick runs.
  dedupeKey?: string | null;
  createdBy?: string | null;
};

// Types the school has switched off (School setup → Notifications). No row = on.
export async function switchedOff(tx: TenantTx): Promise<Set<string>> {
  const rows = await tx.select({ type: notificationSettings.type }).from(notificationSettings).where(eq(notificationSettings.enabled, false));
  return new Set(rows.map((r) => r.type));
}

export async function typeIsOn(tx: TenantTx, type: NotificationType): Promise<boolean> {
  return !(await switchedOff(tx)).has(type);
}

// Adds messages to the queue. A switched-off type queues nothing (plan acceptance: "a
// switched-off type sends nothing"). Returns how many were added (repeats are skipped).
export async function enqueue(tx: TenantTx, schoolId: string, rows: NewMessage[]): Promise<number> {
  if (rows.length === 0) return 0;
  const off = await switchedOff(tx);
  const wanted = rows.filter((r) => !off.has(r.type));
  let added = 0;
  for (let i = 0; i < wanted.length; i += 500) {
    const inserted = await tx
      .insert(messages)
      .values(wanted.slice(i, i + 500).map((r) => ({ ...r, schoolId })))
      .onConflictDoNothing()
      .returning({ id: messages.id });
    added += inserted.length;
  }
  return added;
}

export type DeliveryResult = { sent: number; retrying: number; failed: number; skipped: number };

// Sends everything due for one school. Rows are claimed first ("sending", with FOR UPDATE SKIP
// LOCKED) so two runs at once never send the same message twice.
export async function deliverDue(schoolId: string, now: Date = new Date(), db: Db = getDb(), send: Sender = realSender): Promise<DeliveryResult> {
  const total: DeliveryResult = { sent: 0, retrying: 0, failed: 0, skipped: 0 };
  for (let round = 0; round < 10; round++) {
    const batch = await claim(schoolId, now, db);
    if (batch.rows.length === 0) break;
    const outcomes: { row: Message; error: string | null; skip: string | null }[] = [];
    for (const row of batch.rows) {
      let skip: string | null = null;
      if (batch.off.has(row.type)) skip = "Not sent: this message type is switched off.";
      else if (!batch.channels.includes(row.channel)) skip = `Not sent: ${CHANNEL_LABELS[row.channel]} is off.`;
      if (skip) {
        outcomes.push({ row, error: null, skip });
        continue;
      }
      try {
        await send(row, batch.provider);
        outcomes.push({ row, error: null, skip: null });
      } catch (error) {
        outcomes.push({ row, error: error instanceof Error ? error.message : String(error), skip: null });
      }
    }
    // Sent and skipped rows are saved together (one query each), failures one by one: a school
    // notice to hundreds of parents must not wait on hundreds of round trips.
    await withSchool(
      schoolId,
      async (tx) => {
        const sentIds = outcomes.filter((o) => !o.skip && !o.error).map((o) => o.row.id);
        total.sent += sentIds.length;
        if (sentIds.length) {
          await tx
            .update(messages)
            .set({ status: "sent", attempts: sql`${messages.attempts} + 1`, sentAt: now, lastError: "", lockedAt: null })
            .where(inArray(messages.id, sentIds));
        }
        for (const reason of new Set(outcomes.map((o) => o.skip).filter((s): s is string => s !== null))) {
          const ids = outcomes.filter((o) => o.skip === reason).map((o) => o.row.id);
          total.skipped += ids.length;
          await tx.update(messages).set({ status: "skipped", lastError: reason, lockedAt: null }).where(inArray(messages.id, ids));
        }
        for (const { row, error } of outcomes) {
          if (!error) continue;
          const attempts = row.attempts + 1;
          const next = retryAt(attempts, now);
          if (next) total.retrying++;
          else total.failed++;
          await tx
            .update(messages)
            .set({ status: next ? "queued" : "failed", attempts, nextAttemptAt: next ?? now, lastError: error.slice(0, 300), lockedAt: null })
            .where(eq(messages.id, row.id));
        }
      },
      db,
    );
    if (batch.rows.length < BATCH) break;
  }
  return total;
}

async function claim(schoolId: string, now: Date, db: Db) {
  return withSchool(
    schoolId,
    async (tx) => {
      const stuck = new Date(now.getTime() - STUCK_MINUTES * 60_000);
      const due = tx
        .select({ id: messages.id })
        .from(messages)
        .where(
          or(
            // A new message is due at once; a failed one when its retry time comes.
            and(eq(messages.status, "queued"), or(eq(messages.attempts, 0), lte(messages.nextAttemptAt, now))),
            and(eq(messages.status, "sending"), lt(messages.lockedAt, stuck)),
          ),
        )
        .orderBy(messages.createdAt)
        .limit(BATCH)
        .for("update", { skipLocked: true });
      const rows = await tx.update(messages).set({ status: "sending", lockedAt: now }).where(inArray(messages.id, due)).returning();
      const provider = await readProvider(tx);
      return { rows, provider, channels: openChannels(provider), off: await switchedOff(tx) };
    },
    db,
  );
}
