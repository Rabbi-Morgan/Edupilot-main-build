import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { users } from "./users";

// Who did what, when, with the old and new value. Append-only: the app role may insert
// and read, never update or delete (see drizzle/0003_s1_rls.sql).
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    // Null when nobody was signed in (e.g. a rejected sign-in code).
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    // Name at the time, so the log still reads correctly if the person is renamed.
    actorName: text("actor_name").notNull(),
    // Machine name, e.g. "user.groups_changed". Listed in src/features/audit/actions.ts.
    action: text("action").notNull(),
    // Plain sentence shown in the log, e.g. "Changed groups".
    summary: text("summary").notNull(),
    recordType: text("record_type"),
    recordId: text("record_id"),
    // What the record was called at the time, e.g. "Chioma Obi".
    recordLabel: text("record_label"),
    oldValue: jsonb("old_value"),
    newValue: jsonb("new_value"),
    // Which part of the product: "School app", "Gate", "Data centre"…
    source: text("source").notNull().default("School app"),
    result: text("result", { enum: ["done", "blocked"] }).notNull().default("done"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("audit_log_school_created_idx").on(table.schoolId, table.createdAt)],
);

export type AuditEntry = typeof auditLog.$inferSelect;
