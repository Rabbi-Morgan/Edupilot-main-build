import { boolean, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

// One on/off switch per notification type per school. Stored now (S2), obeyed by the
// sender in S10. Types are listed in src/features/setup/notification-types.ts.
export const notificationSettings = pgTable(
  "notification_settings",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.schoolId, table.type] })],
);
