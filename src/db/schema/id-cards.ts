import { index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { pupils } from "./people";
import { staff } from "./staff";
import { schools } from "./schools";
import { users } from "./users";

// S21: a pupil's ID card (Figma A05.6). One row per card ever issued. The pupil's own gate QR
// is "PUPIL:<qr_token>" (owner's choice: a lost card is cancelled without touching siblings'
// cards). Reporting a card lost cancels it and issues a new row with a new token; the gate
// refuses a cancelled token. S23: a row is either a pupil's card or a staff member's card
// ("STAFF:<qr_token>"), never both (check in drizzle/0051_s23_staff_cards.sql).
export const idCards = pgTable(
  "id_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id").references(() => pupils.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id").references(() => staff.id, { onDelete: "cascade" }),
    // Random, so a card cannot be made from a name or School ID.
    qrToken: text("qr_token").notNull(),
    // The card this one replaced (reported lost), for "Lost, reissued" in the list.
    replacesId: uuid("replaces_id"),
    // Set when the card is reported lost: the gate no longer accepts it.
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    printCount: integer("print_count").notNull().default(0),
    lastPrintedAt: timestamp("last_printed_at", { withTimezone: true }),
    lastPrintedBy: uuid("last_printed_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("id_cards_qr_token_unique").on(table.qrToken), index("id_cards_pupil_idx").on(table.pupilId), index("id_cards_staff_idx").on(table.staffId)],
);

export type IdCard = typeof idCards.$inferSelect;
