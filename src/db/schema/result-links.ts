import { date, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { terms } from "./calendar";
import { pupils } from "./people";
import { schools } from "./schools";
import { users } from "./users";

// S11 result links (brief 15.3, Figma A07.15–17): a link that opens one pupil's report card
// for one term, without signing in, after a second check (last four digits of a guardian's
// phone). Staff copy it into WhatsApp for parents who have no email.
export const resultLinks = pgTable(
  "result_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "cascade" }),
    // SHA-256 of the token in the link: what a visitor's link is looked up by.
    tokenHash: text("token_hash").notNull().unique(),
    // The token itself, encrypted with SECRETS_KEY, so staff can copy the same link again
    // later (owner's choice: "copy for WhatsApp" from the list). Never stored in plain text.
    tokenEncrypted: text("token_encrypted").notNull(),
    // The last day the link works (Figma A07.16 "Expires on").
    expiresOn: date("expires_on", { mode: "string" }).notNull(),
    // Wrong last-four-digits entries since the link was made or last unlocked; locks at 5.
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    openCount: integer("open_count").notNull().default(0),
    lastOpenedAt: timestamp("last_opened_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("result_links_school_term_idx").on(table.schoolId, table.termId), index("result_links_pupil_idx").on(table.pupilId)],
);

// What happened to a link (Figma A07.17 table: Event · By · When). Visitors have no account,
// so "by" is a name: a staff member's, "Visitor" or "System".
export type ResultLinkEvent = "created" | "shared" | "opened" | "wrong_digits" | "locked" | "unlocked" | "revoked" | "fee_blocked";

export const resultLinkEvents = pgTable(
  "result_link_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    linkId: uuid("link_id")
      .notNull()
      .references(() => resultLinks.id, { onDelete: "cascade" }),
    event: text("event").$type<ResultLinkEvent>().notNull(),
    byUserId: uuid("by_user_id").references(() => users.id, { onDelete: "set null" }),
    byName: text("by_name").notNull(),
    // e.g. the guardian a link was shared with on WhatsApp.
    detail: text("detail").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("result_link_events_link_idx").on(table.linkId, table.createdAt)],
);

export type ResultLink = typeof resultLinks.$inferSelect;
