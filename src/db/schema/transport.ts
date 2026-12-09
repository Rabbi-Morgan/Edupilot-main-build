import { sql } from "drizzle-orm";
import { date, index, integer, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { terms } from "./calendar";
import { invoiceLines } from "./fees";
import { pupils } from "./people";
import { schools } from "./schools";
import { staff } from "./staff";
import { users } from "./users";

// S12 transport (brief section 17, Figma A12). Routes have ordered stops; every stop belongs to
// one zone; the bus fee is priced per zone. Scanning on the bus, late-bus messages and live
// tracking are out of scope, but nothing here stops them being added later (brief 17).

export type VehicleStatus = "active" | "off_road";
export type CrewRole = "driver" | "assistant";
export type AssignmentStatus = "active" | "ended";
export type TransportChangeKind = "join" | "leave";

// A school bus (Figma A12.d3). Capacity is the number of pupil seats.
export const vehicles = pgTable(
  "vehicles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    plate: text("plate").notNull(),
    capacity: integer("capacity").notNull(),
    makeModel: text("make_model").notNull().default(""),
    status: text("status").$type<VehicleStatus>().notNull().default("active"),
    lastServiceOn: date("last_service_on", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("vehicles_school_plate_unique").on(table.schoolId, table.plate)],
);

// Drivers and assistants (Figma A12.d4) are staff records (category "Drivers and support",
// owner's choice); transport only adds their role, licence expiry and bus.
export const busCrew = pgTable(
  "bus_crew",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    role: text("role").$type<CrewRole>().notNull(),
    // Drivers only; assistants need no licence (Figma "Not needed").
    licenceExpiresOn: date("licence_expires_on", { mode: "string" }),
    vehicleId: uuid("vehicle_id").references(() => vehicles.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("bus_crew_staff_unique").on(table.staffId)],
);

// A group of stops with one bus fee per term (Figma A12.d5).
export const transportZones = pgTable(
  "transport_zones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // Whole naira per term, like fee items. A change applies to new invoices only.
    feePerTerm: integer("fee_per_term").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("transport_zones_school_name_unique").on(table.schoolId, table.name)],
);

// A bus route (Figma A12.d1, A12.d2). The bus decides the seats; its crew are the driver and
// assistant shown on the route.
export const routes = pgTable(
  "routes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    vehicleId: uuid("vehicle_id").references(() => vehicles.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("routes_school_name_unique").on(table.schoolId, table.name)],
);

// A stop on a route, in order, with its morning pick-up and afternoon drop-off times.
export const routeStops = pgTable(
  "route_stops",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "cascade" }),
    zoneId: uuid("zone_id")
      .notNull()
      .references(() => transportZones.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    // "06:40"; empty when the stop is used one way only.
    morningAt: text("morning_at").notNull().default(""),
    afternoonAt: text("afternoon_at").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("route_stops_route_idx").on(table.routeId)],
);

// A pupil on a bus (Figma A12.d6): route, stop, the term it started and the date it counts from.
// Ending it keeps the row (history); a pupil has at most one active assignment.
export const transportAssignments = pgTable(
  "transport_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    routeId: uuid("route_id")
      .notNull()
      .references(() => routes.id, { onDelete: "restrict" }),
    stopId: uuid("stop_id")
      .notNull()
      .references(() => routeStops.id, { onDelete: "restrict" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "restrict" }),
    effectiveOn: date("effective_on", { mode: "string" }).notNull(),
    status: text("status").$type<AssignmentStatus>().notNull().default("active"),
    endedOn: date("ended_on", { mode: "string" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("transport_assignments_route_idx").on(table.routeId),
    uniqueIndex("transport_assignments_one_active").on(table.pupilId).where(sql`${table.status} = 'active'`),
  ],
);

// A mid-term join or leave (Figma A12.d7): nothing is prorated automatically (owner's choice);
// the Accountant enters a charge or credit with a reason, which lands on the invoice as a line.
export const transportChanges = pgTable(
  "transport_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    kind: text("kind").$type<TransportChangeKind>().notNull(),
    routeName: text("route_name").notNull().default(""),
    effectiveOn: date("effective_on", { mode: "string" }).notNull(),
    // Positive = charge, negative = credit (whole naira).
    amount: integer("amount").notNull(),
    reason: text("reason").notNull(),
    invoiceLineId: uuid("invoice_line_id").references(() => invoiceLines.id, { onDelete: "set null" }),
    enteredBy: uuid("entered_by").references(() => users.id, { onDelete: "set null" }),
    enteredByName: text("entered_by_name").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("transport_changes_school_idx").on(table.schoolId)],
);
