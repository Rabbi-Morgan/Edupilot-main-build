// Who sees which transport page (role matrix A12). Changing anything is checked separately in
// each service with assertCan.
//   Routes, vehicles, drivers, pupil assignment: Administrator, Director, Administration.
//   Zones and zone fees: those, plus the Accountant (sets zone fees).
//   Mid-term join or leave: the Accountant enters lines; the Director sees them.
import { can, ForbiddenError, type Actor } from "@/features/permissions/actor";

export function seesTransport(actor: Actor): boolean {
  return can(actor, "transport.view") || can(actor, "transport.manage") || can(actor, "transport.assign");
}

export function seesZones(actor: Actor): boolean {
  return seesTransport(actor) || can(actor, "transport.fees");
}

export function seesMidTerm(actor: Actor): boolean {
  return can(actor, "transport.midterm") || (can(actor, "fees.view") && can(actor, "transport.view"));
}

export function assertSeesTransport(actor: Actor) {
  if (!seesTransport(actor)) throw new ForbiddenError("transport.view");
}

export function assertSeesZones(actor: Actor) {
  if (!seesZones(actor)) throw new ForbiddenError("transport.view");
}

// Sidebar children under "Transport" (Figma A12 sidebar), in Figma order.
export function transportMenu(actor: Actor): { href: string; label: string }[] {
  return [
    ...(seesTransport(actor)
      ? [
          { href: "/transport", label: "Routes" },
          { href: "/transport/vehicles", label: "Vehicles" },
          { href: "/transport/crew", label: "Drivers and assistants" },
        ]
      : []),
    ...(seesZones(actor) ? [{ href: "/transport/zones", label: "Zones and zone fees" }] : []),
    ...(seesTransport(actor) ? [{ href: "/transport/assignments", label: "Pupil assignment" }] : []),
    ...(seesMidTerm(actor) ? [{ href: "/transport/mid-term", label: "Mid-term join or leave" }] : []),
  ];
}
