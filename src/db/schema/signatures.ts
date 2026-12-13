import { customType, index, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { users } from "./users";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// S22: "My signature" (Figma A07.22 class teacher, A07.23 Head of School). Every save adds a row
// and rows are never changed, so a card approved with an older signature keeps it ("Changing
// your signature does not alter reports already published"). The newest row is the current one.
export const signatures = pgTable(
  "signatures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // PNG drawn or uploaded in the browser, at most 60 KB.
    image: bytea("image").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("signatures_user_idx").on(table.userId, table.createdAt)],
);

export type Signature = typeof signatures.$inferSelect;
