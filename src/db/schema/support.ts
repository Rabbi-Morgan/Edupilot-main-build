import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { platformOwners } from "./platform";
import { schools } from "./schools";
import { users } from "./users";

// S24 Support access (Figma P03). TENANT DATA: the school's Administrator reads and decides its
// own requests (Access → Support access, inside withSchool). The Platform Console writes requests
// and view records on the owner connection ("CROSS-SCHOOL ACCESS", features/platform/support.ts).
export type SupportScope = "pupils" | "attendance" | "fees";

export const supportGrants = pgTable(
  "support_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    requestedBy: uuid("requested_by").references(() => platformOwners.id, { onDelete: "set null" }),
    requestedByName: text("requested_by_name").notNull(),
    reason: text("reason").notNull(),
    scope: text("scope").$type<SupportScope>().notNull(),
    hours: integer("hours").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    // requested → granted or declined; cancelled by the requester before a decision.
    status: text("status").$type<"requested" | "granted" | "declined" | "cancelled">().notNull().default("requested"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedByName: text("decided_by_name"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    // Granted access lasts until endsAt (decidedAt + hours), unless ended sooner.
    endsAt: timestamp("ends_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endedByName: text("ended_by_name"),
  },
  (table) => [index("support_grants_school_idx").on(table.schoolId, table.requestedAt)],
);

// Every console page opened under a grant: who, which page, when (Figma P03 "Session log").
export const supportViews = pgTable(
  "support_views",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    grantId: uuid("grant_id")
      .notNull()
      .references(() => supportGrants.id, { onDelete: "cascade" }),
    ownerName: text("owner_name").notNull(),
    page: text("page").notNull(),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("support_views_grant_idx").on(table.grantId, table.viewedAt)],
);

export type SupportGrant = typeof supportGrants.$inferSelect;
