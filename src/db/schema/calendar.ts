import { date, index, integer, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { schools } from "./schools";

// An academic session, e.g. "2026/27". It always has three terms. Figma A03.2.
export const academicSessions = pgTable(
  "academic_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("academic_sessions_school_name_unique").on(table.schoolId, table.name)],
);

export type TermStatus = "upcoming" | "open" | "closed";

// First, second and third term of a session. Only one term per school can be open.
export const terms = pgTable(
  "terms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => academicSessions.id, { onDelete: "cascade" }),
    // 1, 2 or 3.
    number: integer("number").notNull(),
    opensOn: date("opens_on").notNull(),
    closesOn: date("closes_on").notNull(),
    status: text("status").$type<TermStatus>().notNull().default("upcoming"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("terms_session_number_unique").on(table.sessionId, table.number),
    // The database itself refuses a second open term for the same school.
    uniqueIndex("terms_one_open_per_school")
      .on(table.schoolId)
      .where(sql`${table.status} = 'open'`),
    index("terms_school_idx").on(table.schoolId),
  ],
);

export type AcademicSession = typeof academicSessions.$inferSelect;
export type Term = typeof terms.$inferSelect;
