// Transport set-up (Figma A12.d3 vehicles, A12.d4 drivers and assistants, A12.d5 zones, A12.d1
// and A12.d2 routes with ordered stops). Role matrix A12: the Administrator changes these
// ("Set up buses, routes and zones"); Director and Administration see them ("See transport").
// Zone fees are separate ("Set zone fees", fees.ts) because the Administrator never handles fees.
import { and, asc, count, eq, ne } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { busCrew, routeStops, routes, staff, transportAssignments, transportZones, vehicles, type CrewRole, type VehicleStatus } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { assertSeesTransport, assertSeesZones } from "./access";
import { parseDate } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { parseStopTime } from "./rules";


const clean = (value: string, label: string, max = 80) => {
  const text = value.trim();
  if (!text) throw new InputError(`Enter the ${label}.`);
  if (text.length > max) throw new InputError(`Keep the ${label} to ${max} characters.`);
  return text;
};

// ---- Vehicles ---------------------------------------------------------------------------

export type VehicleInput = { plate: string; capacity: string; makeModel: string; status: string; lastServiceOn: string };

export async function listVehicles(actor: Actor, db: Db = getDb()) {
  assertSeesTransport(actor);
  return withSchool(actor.schoolId, (tx) => tx.select().from(vehicles).orderBy(asc(vehicles.plate)), db);
}

export async function saveVehicle(actor: Actor, id: string | null, input: VehicleInput, db: Db = getDb()): Promise<string> {
  assertCan(actor, "transport.manage");
  const plate = clean(input.plate, "plate number", 20).toUpperCase();
  const capacity = Number(input.capacity.trim());
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 120) throw new InputError("Enter the number of pupil seats, from 1 to 120.");
  const status: VehicleStatus = input.status === "off_road" ? "off_road" : "active";
  const lastServiceOn = input.lastServiceOn.trim() ? parseDate(input.lastServiceOn) : null;
  if (input.lastServiceOn.trim() && !lastServiceOn) throw new InputError("Enter the last service date as a date.");
  const values = { plate, capacity, makeModel: input.makeModel.trim().slice(0, 80), status, lastServiceOn };
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [clash] = await tx.select({ id: vehicles.id }).from(vehicles).where(id ? and(eq(vehicles.plate, plate), ne(vehicles.id, id)) : eq(vehicles.plate, plate));
      if (clash) throw new InputError(`A bus with plate ${plate} is already listed.`);
      if (id) {
        const [old] = await tx.select().from(vehicles).where(eq(vehicles.id, id));
        if (!old) throw new InputError("That bus was not found.");
        // Fewer seats than pupils already on its routes would make the seat check meaningless.
        const onBoard = await pupilsOnVehicle(tx, id);
        if (capacity < onBoard) throw new InputError(`${onBoard} pupils already ride this bus. Move some to another route first.`);
        await tx.update(vehicles).set({ ...values, updatedAt: new Date() }).where(eq(vehicles.id, id));
        await auditAs(tx, actor, { action: "vehicle.changed", summary: `Changed bus ${plate}`, recordType: "vehicle", recordId: id, recordLabel: plate, oldValue: old, newValue: values });
        return id;
      }
      const [row] = await tx.insert(vehicles).values({ schoolId: actor.schoolId, ...values }).returning({ id: vehicles.id });
      await auditAs(tx, actor, { action: "vehicle.added", summary: `Added bus ${plate}`, recordType: "vehicle", recordId: row.id, recordLabel: plate, newValue: values });
      return row.id;
    },
    db,
  );
}

export async function pupilsOnVehicle(tx: TenantTx, vehicleId: string): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(transportAssignments)
    .innerJoin(routes, eq(routes.id, transportAssignments.routeId))
    .where(and(eq(routes.vehicleId, vehicleId), eq(transportAssignments.status, "active")));
  return Number(row?.n ?? 0);
}

// ---- Drivers and assistants (staff records, owner's choice) ------------------------------

export type CrewInput = { staffId: string; role: string; licenceExpiresOn: string; vehicleId: string };

export async function listCrew(actor: Actor, db: Db = getDb()) {
  assertSeesTransport(actor);
  return withSchool(
    actor.schoolId,
    (tx) =>
      tx
        .select({
          id: busCrew.id,
          staffId: busCrew.staffId,
          name: staff.fullName,
          phone: staff.phone,
          role: busCrew.role,
          licenceExpiresOn: busCrew.licenceExpiresOn,
          vehicleId: busCrew.vehicleId,
          plate: vehicles.plate,
        })
        .from(busCrew)
        .innerJoin(staff, eq(staff.id, busCrew.staffId))
        .leftJoin(vehicles, eq(vehicles.id, busCrew.vehicleId))
        .orderBy(asc(busCrew.role), asc(staff.fullName)),
    db,
  );
}

// Staff who can be added as drivers or assistants: active "Drivers and support" staff not yet
// on the list.
export async function crewCandidates(actor: Actor, db: Db = getDb()) {
  assertCan(actor, "transport.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const taken = new Set((await tx.select({ staffId: busCrew.staffId }).from(busCrew)).map((r) => r.staffId));
      const people = await tx
        .select({ id: staff.id, name: staff.fullName })
        .from(staff)
        .where(and(eq(staff.category, "drivers_support"), eq(staff.status, "active")))
        .orderBy(asc(staff.fullName));
      return people.filter((p) => !taken.has(p.id));
    },
    db,
  );
}

export async function saveCrew(actor: Actor, id: string | null, input: CrewInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "transport.manage");
  const role: CrewRole = input.role === "assistant" ? "assistant" : "driver";
  const licenceExpiresOn = input.licenceExpiresOn.trim() ? parseDate(input.licenceExpiresOn) : null;
  if (input.licenceExpiresOn.trim() && !licenceExpiresOn) throw new InputError("Enter the licence expiry as a date.");
  if (role === "driver" && !licenceExpiresOn) throw new InputError("Enter the driver's licence expiry date. It is checked so no one drives on an expired licence.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const vehicleId = input.vehicleId || null;
      if (vehicleId) {
        const [bus] = await tx.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, vehicleId));
        if (!bus) throw new InputError("Choose a bus from the list.");
      }
      const values = { role, licenceExpiresOn: role === "driver" ? licenceExpiresOn : null, vehicleId };
      if (id) {
        const [old] = await tx.select().from(busCrew).where(eq(busCrew.id, id));
        if (!old) throw new InputError("That person is not on the transport list.");
        await tx.update(busCrew).set(values).where(eq(busCrew.id, id));
        await auditAs(tx, actor, { action: "bus_crew.changed", summary: `Changed a ${role}'s details`, recordType: "bus_crew", recordId: id, oldValue: old, newValue: values });
        return;
      }
      const [person] = await tx
        .select({ id: staff.id, name: staff.fullName })
        .from(staff)
        .where(and(eq(staff.id, input.staffId), eq(staff.category, "drivers_support")));
      if (!person) throw new InputError("Choose a staff member listed under Drivers and support (Staff → Add staff).");
      const [taken] = await tx.select({ id: busCrew.id }).from(busCrew).where(eq(busCrew.staffId, person.id));
      if (taken) throw new InputError(`${person.name} is already on the transport list.`);
      const [row] = await tx.insert(busCrew).values({ schoolId: actor.schoolId, staffId: person.id, ...values }).returning({ id: busCrew.id });
      await auditAs(tx, actor, { action: "bus_crew.added", summary: `Added ${person.name} as ${role}`, recordType: "bus_crew", recordId: row.id, recordLabel: person.name, newValue: values });
    },
    db,
  );
}

// ---- Zones ------------------------------------------------------------------------------

export async function listZones(actor: Actor, db: Db = getDb()) {
  assertSeesZones(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const zones = await tx.select().from(transportZones).orderBy(asc(transportZones.name));
      const stops = await tx.select({ zoneId: routeStops.zoneId }).from(routeStops);
      const riders = await tx
        .select({ zoneId: routeStops.zoneId })
        .from(transportAssignments)
        .innerJoin(routeStops, eq(routeStops.id, transportAssignments.stopId))
        .where(eq(transportAssignments.status, "active"));
      const tally = (list: { zoneId: string }[], id: string) => list.filter((r) => r.zoneId === id).length;
      return zones.map((z) => ({ ...z, stops: tally(stops, z.id), pupils: tally(riders, z.id) }));
    },
    db,
  );
}

export async function saveZoneName(actor: Actor, id: string | null, name: string, db: Db = getDb()): Promise<string> {
  assertCan(actor, "transport.manage");
  const zoneName = clean(name, "zone name", 60);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [clash] = await tx
        .select({ id: transportZones.id })
        .from(transportZones)
        .where(id ? and(eq(transportZones.name, zoneName), ne(transportZones.id, id)) : eq(transportZones.name, zoneName));
      if (clash) throw new InputError(`There is already a zone called ${zoneName}.`);
      if (id) {
        const [old] = await tx.select().from(transportZones).where(eq(transportZones.id, id));
        if (!old) throw new InputError("That zone was not found.");
        await tx.update(transportZones).set({ name: zoneName, updatedAt: new Date() }).where(eq(transportZones.id, id));
        await auditAs(tx, actor, { action: "zone.renamed", summary: `Renamed zone ${old.name} to ${zoneName}`, recordType: "zone", recordId: id, oldValue: { name: old.name }, newValue: { name: zoneName } });
        return id;
      }
      const [row] = await tx.insert(transportZones).values({ schoolId: actor.schoolId, name: zoneName }).returning({ id: transportZones.id });
      await auditAs(tx, actor, { action: "zone.added", summary: `Added zone ${zoneName}`, recordType: "zone", recordId: row.id, recordLabel: zoneName });
      return row.id;
    },
    db,
  );
}

// ---- Routes and stops -------------------------------------------------------------------

export async function saveRoute(actor: Actor, id: string | null, input: { name: string; vehicleId: string }, db: Db = getDb()): Promise<string> {
  assertCan(actor, "transport.manage");
  const name = clean(input.name, "route name", 60);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const vehicleId = input.vehicleId || null;
      if (vehicleId) {
        const [bus] = await tx.select().from(vehicles).where(eq(vehicles.id, vehicleId));
        if (!bus) throw new InputError("Choose a bus from the list.");
        if (id) {
          const riders = await ridersOnRoute(tx, id);
          if (riders > bus.capacity) throw new InputError(`${riders} pupils ride this route; bus ${bus.plate} has ${bus.capacity} seats.`);
        }
      }
      const [clash] = await tx.select({ id: routes.id }).from(routes).where(id ? and(eq(routes.name, name), ne(routes.id, id)) : eq(routes.name, name));
      if (clash) throw new InputError(`There is already a route called ${name}.`);
      if (id) {
        const [old] = await tx.select().from(routes).where(eq(routes.id, id));
        if (!old) throw new InputError("That route was not found.");
        await tx.update(routes).set({ name, vehicleId, updatedAt: new Date() }).where(eq(routes.id, id));
        await auditAs(tx, actor, { action: "route.changed", summary: `Changed route ${name}`, recordType: "route", recordId: id, recordLabel: name, oldValue: { name: old.name, vehicleId: old.vehicleId }, newValue: { name, vehicleId } });
        return id;
      }
      const [row] = await tx.insert(routes).values({ schoolId: actor.schoolId, name, vehicleId }).returning({ id: routes.id });
      await auditAs(tx, actor, { action: "route.added", summary: `Added route ${name}`, recordType: "route", recordId: row.id, recordLabel: name, newValue: { vehicleId } });
      return row.id;
    },
    db,
  );
}

export async function ridersOnRoute(tx: TenantTx, routeId: string): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(transportAssignments)
    .where(and(eq(transportAssignments.routeId, routeId), eq(transportAssignments.status, "active")));
  return Number(row?.n ?? 0);
}

export type StopInput = { name: string; zoneId: string; morningAt: string; afternoonAt: string };

export async function addStop(actor: Actor, routeId: string, input: StopInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "transport.manage");
  const name = clean(input.name, "stop name", 80);
  const morningAt = parseStopTime(input.morningAt, "morning time");
  const afternoonAt = parseStopTime(input.afternoonAt, "afternoon time");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [route] = await tx.select().from(routes).where(eq(routes.id, routeId));
      if (!route) throw new InputError("That route was not found.");
      const [zone] = await tx.select().from(transportZones).where(eq(transportZones.id, input.zoneId));
      if (!zone) throw new InputError("Choose the stop's zone. Every stop belongs to one zone, which sets the bus fee.");
      const [last] = await tx.select({ n: count() }).from(routeStops).where(eq(routeStops.routeId, routeId));
      const position = Number(last?.n ?? 0) + 1;
      const [row] = await tx
        .insert(routeStops)
        .values({ schoolId: actor.schoolId, routeId, zoneId: zone.id, name, position, morningAt, afternoonAt })
        .returning({ id: routeStops.id });
      await auditAs(tx, actor, {
        action: "route_stop.added",
        summary: `Added stop ${name} to ${route.name}`,
        recordType: "route_stop",
        recordId: row.id,
        recordLabel: name,
        newValue: { zone: zone.name, position, morningAt, afternoonAt },
      });
    },
    db,
  );
}

// Moves a stop one place up or down (Figma "drag to reorder"; buttons work on a phone too).
export async function moveStop(actor: Actor, stopId: string, direction: "up" | "down", db: Db = getDb()): Promise<void> {
  assertCan(actor, "transport.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [stop] = await tx.select().from(routeStops).where(eq(routeStops.id, stopId));
      if (!stop) throw new InputError("That stop was not found.");
      const list = await tx.select().from(routeStops).where(eq(routeStops.routeId, stop.routeId)).orderBy(asc(routeStops.position));
      const index = list.findIndex((s) => s.id === stop.id);
      const swap = list[direction === "up" ? index - 1 : index + 1];
      if (!swap) return;
      await tx.update(routeStops).set({ position: swap.position }).where(eq(routeStops.id, stop.id));
      await tx.update(routeStops).set({ position: stop.position }).where(eq(routeStops.id, swap.id));
      await auditAs(tx, actor, { action: "route_stop.moved", summary: `Moved stop ${stop.name} ${direction}`, recordType: "route_stop", recordId: stop.id, oldValue: { position: stop.position }, newValue: { position: swap.position } });
    },
    db,
  );
}

export async function removeStop(actor: Actor, stopId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "transport.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [stop] = await tx.select().from(routeStops).where(eq(routeStops.id, stopId));
      if (!stop) throw new InputError("That stop was not found.");
      const [used] = await tx.select({ n: count() }).from(transportAssignments).where(eq(transportAssignments.stopId, stopId));
      if (Number(used?.n ?? 0) > 0) throw new InputError(`Pupils have been assigned to ${stop.name}. Move them to another stop first; the stop is kept for their history.`);
      await tx.delete(routeStops).where(eq(routeStops.id, stopId));
      const rest = await tx.select().from(routeStops).where(eq(routeStops.routeId, stop.routeId)).orderBy(asc(routeStops.position));
      for (const [index, row] of rest.entries()) {
        if (row.position !== index + 1) await tx.update(routeStops).set({ position: index + 1 }).where(eq(routeStops.id, row.id));
      }
      await auditAs(tx, actor, { action: "route_stop.removed", summary: `Removed stop ${stop.name}`, recordType: "route_stop", recordId: stop.id, oldValue: stop });
    },
    db,
  );
}
