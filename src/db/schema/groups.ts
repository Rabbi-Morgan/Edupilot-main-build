import { pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { users } from "./users";

// Permission groups (Administrator, Director, Class Teacher…). Each school gets the
// standard set when it is created (SQL function edupilot_seed_school, drizzle/0003_s1_rls.sql).
export const groups = pgTable(
  "groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    // Stable code name used in code and seeds, e.g. "class_teacher".
    key: text("key").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("groups_school_key_unique").on(table.schoolId, table.key)],
);

// Which groups a person belongs to. A person can be in several; they get the union.
export const userGroups = pgTable(
  "user_groups",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.groupId] })],
);

// What each group may do. One row per (group, permission) that is switched on.
// Permission keys are listed in src/features/permissions/catalogue.ts.
export const groupPermissions = pgTable(
  "group_permissions",
  {
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    permission: text("permission").notNull(),
  },
  (table) => [primaryKey({ columns: [table.groupId, table.permission] })],
);

export type Group = typeof groups.$inferSelect;
