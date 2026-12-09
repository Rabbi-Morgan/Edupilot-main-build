// Pupil assignment (Figma A12.d6): pupil, route, stop, term and the date it counts from.
// Role matrix A12: Administrator and Administration assign ("Put pupils on buses"); Director
// sees. Seats are checked on every assignment: warnings at 80 and 95 percent, and a full bus
// refuses another pupil (owner's choice). The bus fee is billed on the next invoice issued
// (owner's choice); a charge for the current term is the Accountant's mid-term line.
import { and, asc, eq, ne } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classArms, classes, pupils, routeStops, routes, terms, transportAssignments, transportZones, vehicles } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { openTerm } from "@/features/results/access";
import { parseDate } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { routeRows, type RouteRow } from "./overview";
import { seatLevel } from "./rules";
import { assertSeesTransport } from "./access";
import { ridersOnRoute } from "./setup";

export type AssignmentRow = {
  id: string;
  pupilId: string;
  pupilName: string;
  admissionNumber: string;
  className: string;
  routeId: string;
  routeName: string;
  stopName: string;
  zoneName: string;
  termLabel: string;
  effectiveOn: string;
};

export type AssignmentPage = { routes: RouteRow[]; rows: AssignmentRow[] };

export async function listAssignments(actor: Actor, db: Db = getDb()): Promise<AssignmentPage> {
  assertSeesTransport(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({
          id: transportAssignments.id,
          pupilId: pupils.id,
          firstName: pupils.firstName,
          lastName: pupils.lastName,
          admissionNumber: pupils.admissionNumber,
          className: classes.name,
          armName: classArms.name,
          routeId: routes.id,
          routeName: routes.name,
          stopName: routeStops.name,
          zoneName: transportZones.name,
          termNumber: terms.number,
          effectiveOn: transportAssignments.effectiveOn,
        })
        .from(transportAssignments)
        .innerJoin(pupils, eq(pupils.id, transportAssignments.pupilId))
        .innerJoin(routes, eq(routes.id, transportAssignments.routeId))
        .innerJoin(routeStops, eq(routeStops.id, transportAssignments.stopId))
        .innerJoin(transportZones, eq(transportZones.id, routeStops.zoneId))
        .innerJoin(terms, eq(terms.id, transportAssignments.termId))
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .where(eq(transportAssignments.status, "active"))
        .orderBy(asc(routes.name), asc(pupils.lastName), asc(pupils.firstName));
      return {
        routes: await routeRows(tx),
        rows: rows.map((r) => ({
          id: r.id,
          pupilId: r.pupilId,
          pupilName: `${r.firstName} ${r.lastName}`,
          admissionNumber: r.admissionNumber,
          className: r.className ? `${r.className}${r.armName ?? ""}` : "",
          routeId: r.routeId,
          routeName: r.routeName,
          stopName: r.stopName,
          zoneName: r.zoneName,
          termLabel: ["", "First", "Second", "Third"][r.termNumber] ?? `Term ${r.termNumber}`,
          effectiveOn: r.effectiveOn,
        })),
      };
    },
    db,
  );
}

// The routes and stops for the Assign form, with each route's seat level.
export async function assignmentChoices(actor: Actor, db: Db = getDb()) {
  assertCan(actor, "transport.assign");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const list = await routeRows(tx);
      const stops = await tx
        .select({ id: routeStops.id, routeId: routeStops.routeId, name: routeStops.name, zoneName: transportZones.name })
        .from(routeStops)
        .innerJoin(transportZones, eq(transportZones.id, routeStops.zoneId))
        .orderBy(asc(routeStops.position));
      return list.map((r) => ({ ...r, stopList: stops.filter((s) => s.routeId === r.id) }));
    },
    db,
  );
}

export type AssignInput = { pupil: string; stopId: string; effectiveOn: string };
export type AssignResult = { warning: string | null };

async function findPupil(tx: TenantTx, pupil: string) {
  const text = pupil.trim();
  if (!text) throw new InputError("Enter the pupil's School ID, from their profile.");
  const [row] = await tx
    .select({ id: pupils.id, firstName: pupils.firstName, lastName: pupils.lastName, status: pupils.status })
    .from(pupils)
    .where(/^[0-9a-f-]{36}$/i.test(text) ? eq(pupils.id, text) : eq(pupils.admissionNumber, text.toUpperCase()));
  if (!row) throw new InputError(`No pupil has the School ID ${text}.`);
  if (row.status !== "active") throw new InputError(`${row.firstName} ${row.lastName} is not an active pupil.`);
  return row;
}

// Warning text shown after an assignment that leaves the bus at or above 80 percent.
function seatWarning(routeName: string, taken: number, capacity: number): string | null {
  const level = seatLevel(taken, capacity);
  if (level === "full") return `${routeName} is now full (${taken} of ${capacity} seats).`;
  if (level === "almost_full") return `${routeName} is almost full: ${taken} of ${capacity} seats.`;
  if (level === "busy") return `${routeName} is filling up: ${taken} of ${capacity} seats.`;
  return null;
}

// Puts a pupil on a bus, or moves them to another stop or route (the old assignment ends the
// day before the new one counts from, so the history shows both).
export async function assignPupil(actor: Actor, input: AssignInput, db: Db = getDb()): Promise<AssignResult> {
  assertCan(actor, "transport.assign");
  const effectiveOn = parseDate(input.effectiveOn);
  if (!effectiveOn) throw new InputError("Enter the date the pupil starts on this bus.");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const pupil = await findPupil(tx, input.pupil);
      const [stop] = await tx
        .select({ id: routeStops.id, name: routeStops.name, routeId: routes.id, routeName: routes.name, capacity: vehicles.capacity, zoneName: transportZones.name })
        .from(routeStops)
        .innerJoin(routes, eq(routes.id, routeStops.routeId))
        .innerJoin(transportZones, eq(transportZones.id, routeStops.zoneId))
        .leftJoin(vehicles, eq(vehicles.id, routes.vehicleId))
        .where(eq(routeStops.id, input.stopId));
      if (!stop) throw new InputError("Choose the route and stop.");
      if (!stop.capacity) throw new InputError(`${stop.routeName} has no bus yet. Give the route a bus first (Transport → Routes).`);
      const term = await openTerm(tx);

      const [current] = await tx
        .select()
        .from(transportAssignments)
        .where(and(eq(transportAssignments.pupilId, pupil.id), eq(transportAssignments.status, "active")));
      if (current?.stopId === stop.id) throw new InputError(`${pupil.firstName} already gets on at ${stop.name}.`);
      const sameRoute = current?.routeId === stop.routeId;
      const taken = await ridersOnRoute(tx, stop.routeId);
      // Moving stops on the same route does not take another seat.
      if (!sameRoute && taken >= stop.capacity) {
        throw new InputError(`${stop.routeName} is full: ${taken} of ${stop.capacity} seats are taken. Choose another route or a bigger bus.`);
      }
      if (current) {
        if (effectiveOn <= current.effectiveOn) throw new InputError(`The new stop must start after ${pupil.firstName}'s current one (${current.effectiveOn}).`);
        await tx.update(transportAssignments).set({ status: "ended", endedOn: effectiveOn }).where(eq(transportAssignments.id, current.id));
      }
      const [row] = await tx
        .insert(transportAssignments)
        .values({ schoolId: actor.schoolId, pupilId: pupil.id, routeId: stop.routeId, stopId: stop.id, termId: term.id, effectiveOn, createdBy: actor.userId })
        .returning({ id: transportAssignments.id });
      const name = `${pupil.firstName} ${pupil.lastName}`;
      await auditAs(tx, actor, {
        action: current ? "transport.moved" : "transport.assigned",
        summary: current ? `Moved ${name} to ${stop.routeName}, ${stop.name}` : `Put ${name} on ${stop.routeName}, ${stop.name}`,
        recordType: "transport_assignment",
        recordId: row.id,
        recordLabel: name,
        oldValue: current ? { routeId: current.routeId, stopId: current.stopId } : null,
        newValue: { route: stop.routeName, stop: stop.name, zone: stop.zoneName, effectiveOn, term: term.label },
      });
      return { warning: seatWarning(stop.routeName, sameRoute ? taken : taken + 1, stop.capacity) };
    },
    db,
  );
}

// Takes a pupil off the bus from a date. The row is kept for history.
export async function endAssignment(actor: Actor, assignmentId: string, endedOn: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "transport.assign");
  const day = parseDate(endedOn);
  if (!day) throw new InputError("Enter the last day on the bus.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ id: transportAssignments.id, effectiveOn: transportAssignments.effectiveOn, firstName: pupils.firstName, lastName: pupils.lastName })
        .from(transportAssignments)
        .innerJoin(pupils, eq(pupils.id, transportAssignments.pupilId))
        .where(and(eq(transportAssignments.id, assignmentId), eq(transportAssignments.status, "active")));
      if (!row) throw new InputError("That pupil is not on a bus.");
      if (day < row.effectiveOn) throw new InputError(`The last day cannot be before the start (${row.effectiveOn}).`);
      await tx.update(transportAssignments).set({ status: "ended", endedOn: day }).where(eq(transportAssignments.id, row.id));
      await auditAs(tx, actor, {
        action: "transport.ended",
        summary: `Took ${row.firstName} ${row.lastName} off the bus from ${day}`,
        recordType: "transport_assignment",
        recordId: row.id,
        oldValue: { status: "active" },
        newValue: { status: "ended", endedOn: day },
      });
    },
    db,
  );
}

// Pupils without a bus, for the School ID suggestions on the Assign form.
export async function pupilsWithoutBus(actor: Actor, db: Db = getDb()) {
  assertCan(actor, "transport.assign");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const riding = new Set(
        (await tx.select({ id: transportAssignments.pupilId }).from(transportAssignments).where(eq(transportAssignments.status, "active"))).map((r) => r.id),
      );
      const list = await tx
        .select({ id: pupils.id, admissionNumber: pupils.admissionNumber, firstName: pupils.firstName, lastName: pupils.lastName })
        .from(pupils)
        .where(ne(pupils.status, "withdrawn"))
        .orderBy(asc(pupils.lastName), asc(pupils.firstName));
      return list.filter((p) => !riding.has(p.id));
    },
    db,
  );
}
