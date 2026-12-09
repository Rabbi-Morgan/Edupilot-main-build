// What the route pages show (Figma A12.d1 Routes, A12.d2 Route detail): each route's bus, crew,
// stops and seats taken. Anyone with a transport permission sees them.
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { busCrew, classArms, classes, pupils, routeStops, routes, staff, transportAssignments, transportZones, vehicles } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import type { Actor } from "@/features/permissions/actor";
import { seatLevel, seatPercent, type SeatLevel } from "./rules";
import { assertSeesTransport } from "./access";

export type RouteRow = {
  id: string;
  name: string;
  vehicleId: string | null;
  plate: string | null;
  capacity: number | null;
  driver: { name: string; phone: string } | null;
  assistant: string | null;
  stops: number;
  riders: number;
  percent: number;
  level: SeatLevel;
};

async function crewByVehicle(tx: TenantTx) {
  const crew = await tx
    .select({ vehicleId: busCrew.vehicleId, role: busCrew.role, name: staff.fullName, phone: staff.phone })
    .from(busCrew)
    .innerJoin(staff, eq(staff.id, busCrew.staffId));
  const byVehicle = new Map<string, { driver: { name: string; phone: string } | null; assistant: string | null }>();
  for (const c of crew) {
    if (!c.vehicleId) continue;
    const entry = byVehicle.get(c.vehicleId) ?? { driver: null, assistant: null };
    if (c.role === "driver" && !entry.driver) entry.driver = { name: c.name, phone: c.phone };
    if (c.role === "assistant" && !entry.assistant) entry.assistant = c.name;
    byVehicle.set(c.vehicleId, entry);
  }
  return byVehicle;
}

export async function routeRows(tx: TenantTx): Promise<RouteRow[]> {
  const list = await tx
    .select({ id: routes.id, name: routes.name, vehicleId: routes.vehicleId, plate: vehicles.plate, capacity: vehicles.capacity })
    .from(routes)
    .leftJoin(vehicles, eq(vehicles.id, routes.vehicleId))
    .orderBy(asc(routes.name));
  const stops = await tx.select({ routeId: routeStops.routeId }).from(routeStops);
  const riders = await tx.select({ routeId: transportAssignments.routeId }).from(transportAssignments).where(eq(transportAssignments.status, "active"));
  const crew = await crewByVehicle(tx);
  return list.map((r) => {
    const taken = riders.filter((x) => x.routeId === r.id).length;
    const people = r.vehicleId ? crew.get(r.vehicleId) : undefined;
    return {
      ...r,
      driver: people?.driver ?? null,
      assistant: people?.assistant ?? null,
      stops: stops.filter((x) => x.routeId === r.id).length,
      riders: taken,
      percent: r.capacity ? seatPercent(taken, r.capacity) : 0,
      level: seatLevel(taken, r.capacity),
    };
  });
}

export async function listRoutes(actor: Actor, db: Db = getDb()): Promise<RouteRow[]> {
  assertSeesTransport(actor);
  return withSchool(actor.schoolId, (tx) => routeRows(tx), db);
}

export type RouteDetail = {
  route: RouteRow;
  lastServiceOn: string | null;
  stops: { id: string; position: number; name: string; zoneId: string; zoneName: string; morningAt: string; afternoonAt: string; pupils: number }[];
  pupils: { assignmentId: string; pupilId: string; name: string; className: string; stopName: string; effectiveOn: string }[];
};

export async function getRoute(actor: Actor, routeId: string, db: Db = getDb()): Promise<RouteDetail | null> {
  assertSeesTransport(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const route = (await routeRows(tx)).find((r) => r.id === routeId);
      if (!route) return null;
      const [bus] = route.vehicleId ? await tx.select({ lastServiceOn: vehicles.lastServiceOn }).from(vehicles).where(eq(vehicles.id, route.vehicleId)) : [];
      const stops = await tx
        .select({
          id: routeStops.id,
          position: routeStops.position,
          name: routeStops.name,
          zoneId: routeStops.zoneId,
          zoneName: transportZones.name,
          morningAt: routeStops.morningAt,
          afternoonAt: routeStops.afternoonAt,
        })
        .from(routeStops)
        .innerJoin(transportZones, eq(transportZones.id, routeStops.zoneId))
        .where(eq(routeStops.routeId, routeId))
        .orderBy(asc(routeStops.position));
      const riders = await tx
        .select({
          assignmentId: transportAssignments.id,
          pupilId: pupils.id,
          firstName: pupils.firstName,
          lastName: pupils.lastName,
          className: classes.name,
          armName: classArms.name,
          stopId: transportAssignments.stopId,
          stopName: routeStops.name,
          effectiveOn: transportAssignments.effectiveOn,
        })
        .from(transportAssignments)
        .innerJoin(pupils, eq(pupils.id, transportAssignments.pupilId))
        .innerJoin(routeStops, eq(routeStops.id, transportAssignments.stopId))
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .where(and(eq(transportAssignments.routeId, routeId), eq(transportAssignments.status, "active")))
        .orderBy(asc(pupils.lastName), asc(pupils.firstName));
      return {
        route,
        lastServiceOn: bus?.lastServiceOn ?? null,
        stops: stops.map((s) => ({ ...s, pupils: riders.filter((r) => r.stopId === s.id).length })),
        pupils: riders.map((r) => ({
          assignmentId: r.assignmentId,
          pupilId: r.pupilId,
          name: `${r.firstName} ${r.lastName}`,
          className: r.className ? `${r.className}${r.armName ?? ""}` : "",
          stopName: r.stopName,
          effectiveOn: r.effectiveOn,
        })),
      };
    },
    db,
  );
}

// For the parent portal (S11 "bus route and zone" slot) and the pupil's own view: route, zone,
// stop and times of each pupil's current bus.
export type PupilBus = { routeName: string; zoneName: string; stopName: string; morningAt: string; afternoonAt: string; plate: string | null };

export async function busesOf(tx: TenantTx, pupilIds: string[]): Promise<Map<string, PupilBus>> {
  if (pupilIds.length === 0) return new Map();
  const rows = await tx
    .select({
      pupilId: transportAssignments.pupilId,
      routeName: routes.name,
      zoneName: transportZones.name,
      stopName: routeStops.name,
      morningAt: routeStops.morningAt,
      afternoonAt: routeStops.afternoonAt,
      plate: vehicles.plate,
    })
    .from(transportAssignments)
    .innerJoin(routes, eq(routes.id, transportAssignments.routeId))
    .innerJoin(routeStops, eq(routeStops.id, transportAssignments.stopId))
    .innerJoin(transportZones, eq(transportZones.id, routeStops.zoneId))
    .leftJoin(vehicles, eq(vehicles.id, routes.vehicleId))
    .where(and(inArray(transportAssignments.pupilId, pupilIds), eq(transportAssignments.status, "active")));
  return new Map(rows.map(({ pupilId, ...bus }) => [pupilId, bus]));
}
