import { boolean, date, index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { users } from "./users";

// Figma A13 legend (owner's choice in S5): School event, Exam or results, Fees, Holiday,
// Activity. Holidays close the school: they are taken out of the open days (S6 attendance).
export type EventType = "school_event" | "exam" | "fees" | "holiday" | "activity";
// Parents see an event only once it is approved (plan S5).
export type EventStatus = "pending" | "approved";
export type EventSource = "manual" | "csv" | "ics";

// One calendar entry (Figma A13). A one-day event has ends_on = starts_on.
export const calendarEvents = pgTable(
  "calendar_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    type: text("type").$type<EventType>().notNull(),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    endsOn: date("ends_on", { mode: "string" }).notNull(),
    // "10:00" or empty for an all-day event.
    startTime: text("start_time").notNull().default(""),
    endTime: text("end_time").notNull().default(""),
    place: text("place").notNull().default(""),
    notes: text("notes").notNull().default(""),
    // Figma "Who sees this": all staff, all parents, and optionally only some levels.
    forStaff: boolean("for_staff").notNull().default(true),
    forParents: boolean("for_parents").notNull().default(true),
    // Level keys (src/features/setup/levels.ts). Empty = every level.
    levels: text("levels").array().notNull().default([]),
    status: text("status").$type<EventStatus>().notNull().default("pending"),
    source: text("source").$type<EventSource>().notNull().default("manual"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("calendar_events_school_start_idx").on(table.schoolId, table.startsOn),
    index("calendar_events_school_status_idx").on(table.schoolId, table.status),
  ],
);

// Open days ticked by hand when the school does not use the calendar ("calendar not used").
export const openDays = pgTable(
  "open_days",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.schoolId, table.day] })],
);

export type CalendarEvent = typeof calendarEvents.$inferSelect;
