import { sql } from "drizzle-orm";
import { boolean, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { guardians, pupils } from "./people";
import { schools } from "./schools";
import { users } from "./users";

// S10 notifications. Every message to a parent is first a row here: the queue and the delivery
// log are the same table, so nothing is sent that is not recorded (plan S10: "message queue
// with retry and delivery log"). Postgres is the queue; no Redis (owner's choice).

export type MessageChannel = "email" | "sms" | "whatsapp";
// queued: waiting (again, after a failure, until next_attempt_at). sending: claimed by a run.
// sent: the provider accepted it. failed: gave up after the last retry. skipped: not sent
// because its type or channel was switched off before it went.
export type MessageStatus = "queued" | "sending" | "sent" | "failed" | "skipped";

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    // A notification type key (src/features/setup/notification-types.ts).
    type: text("type").notNull(),
    channel: text("channel").$type<MessageChannel>().notNull(),
    // Email address, or phone digits for SMS and WhatsApp.
    recipient: text("recipient").notNull(),
    recipientName: text("recipient_name").notNull().default(""),
    guardianId: uuid("guardian_id").references(() => guardians.id, { onDelete: "set null" }),
    pupilId: uuid("pupil_id").references(() => pupils.id, { onDelete: "set null" }),
    broadcastId: uuid("broadcast_id").references(() => broadcasts.id, { onDelete: "set null" }),
    subject: text("subject").notNull().default(""),
    // Plain text: the email text and the SMS / WhatsApp body.
    body: text("body").notNull(),
    html: text("html"),
    // Stops the same message being queued twice, e.g. "absence:<pupil>:<day>:sms". Null for
    // messages that can repeat.
    dedupeKey: text("dedupe_key"),
    status: text("status").$type<MessageStatus>().notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lastError: text("last_error").notNull().default(""),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    // The person who started it (a broadcast, "Send absence notices"); null for automatic ones.
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("messages_school_dedupe_unique").on(table.schoolId, table.dedupeKey).where(sql`${table.dedupeKey} is not null`),
    index("messages_due_idx").on(table.schoolId, table.status, table.nextAttemptAt),
    index("messages_school_created_idx").on(table.schoolId, table.createdAt),
    index("messages_pupil_idx").on(table.pupilId),
  ],
);

// An important notice sent to many parents at once (Figma A14.d2 Broadcast).
export type BroadcastAudience = "all" | "levels" | "classes";

export const broadcasts = pgTable(
  "broadcasts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    audience: text("audience").$type<BroadcastAudience>().notNull(),
    // Level keys or class arm ids, by audience.
    targets: text("targets").array().notNull().default([]),
    channels: text("channels").array().$type<MessageChannel[]>().notNull(),
    recipients: integer("recipients").notNull().default(0),
    sentBy: uuid("sent_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("broadcasts_school_created_idx").on(table.schoolId, table.createdAt)],
);

// The school's own SMS / WhatsApp provider account (Termii, owner's choice). Off until a key is
// saved and the channel is ticked; the school pays for these (brief section 12). The key is
// stored encrypted (src/features/notices/secret.ts), never shown again after saving.
export const messagingChannels = pgTable("messaging_channels", {
  schoolId: uuid("school_id")
    .primaryKey()
    .references(() => schools.id, { onDelete: "cascade" }),
  smsEnabled: boolean("sms_enabled").notNull().default(false),
  whatsappEnabled: boolean("whatsapp_enabled").notNull().default(false),
  apiKeyEncrypted: text("api_key_encrypted").notNull().default(""),
  // Termii sender ID (registered with Termii), e.g. "Wakefield".
  senderId: text("sender_id").notNull().default(""),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Message = typeof messages.$inferSelect;
export type Broadcast = typeof broadcasts.$inferSelect;
