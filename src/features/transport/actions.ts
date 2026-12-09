"use server";
// Server actions for transport. Each finds the signed-in person and hands over to a service,
// which checks the permission (assertCan) itself.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { assignPupil, endAssignment } from "./assignments";
import { saveMidTermRule, saveZoneFee } from "./fees";
import { addMidTermChange } from "./midterm";
import { addStop, moveStop, removeStop, saveCrew, saveRoute, saveVehicle, saveZoneName } from "./setup";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

// InputError / ForbiddenError become a message on the screen; anything else is a real bug.
async function attempt<T>(work: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { ok: false, error: error.message };
    throw error;
  }
}

function done(message: string): FormState {
  revalidatePath("/transport", "layout");
  return { message };
}

export async function saveVehicleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const id = text(form, "id") || null;
  const result = await attempt(() =>
    saveVehicle(actor, id, {
      plate: text(form, "plate"),
      capacity: text(form, "capacity"),
      makeModel: text(form, "makeModel"),
      status: text(form, "status"),
      lastServiceOn: text(form, "lastServiceOn"),
    }),
  );
  return result.ok ? done(id ? "Bus saved." : "Bus added.") : { error: result.error };
}

export async function saveCrewAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const id = text(form, "id") || null;
  const result = await attempt(() =>
    saveCrew(actor, id, { staffId: text(form, "staffId"), role: text(form, "role"), licenceExpiresOn: text(form, "licenceExpiresOn"), vehicleId: text(form, "vehicleId") }),
  );
  return result.ok ? done(id ? "Saved." : "Added to the transport list.") : { error: result.error };
}

export async function saveZoneAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const id = text(form, "id") || null;
  const result = await attempt(() => saveZoneName(actor, id, text(form, "name")));
  return result.ok ? done(id ? "Zone renamed." : "Zone added.") : { error: result.error };
}

export async function saveZoneFeeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() => saveZoneFee(actor, text(form, "zoneId"), text(form, "fee")));
  return result.ok ? done("Zone fee saved. It applies to new invoices.") : { error: result.error };
}

export async function saveMidTermRuleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() => saveMidTermRule(actor, text(form, "rule")));
  return result.ok ? done("Mid-term rule saved.") : { error: result.error };
}

export async function saveRouteAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const id = text(form, "id") || null;
  const result = await attempt(() => saveRoute(actor, id, { name: text(form, "name"), vehicleId: text(form, "vehicleId") }));
  if (!result.ok) return { error: result.error };
  revalidatePath("/transport", "layout");
  redirect(`/transport/routes/${result.value}`);
}

export async function addStopAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    addStop(actor, text(form, "routeId"), { name: text(form, "name"), zoneId: text(form, "zoneId"), morningAt: text(form, "morningAt"), afternoonAt: text(form, "afternoonAt") }),
  );
  return result.ok ? done("Stop added.") : { error: result.error };
}

// Small buttons on the stop list (up, down, remove): plain form actions, errors shown as a
// query message on the route page.
export async function moveStopAction(form: FormData): Promise<void> {
  const actor = await requireActor();
  const direction = text(form, "direction") === "up" ? "up" : "down";
  await moveStop(actor, text(form, "stopId"), direction);
  revalidatePath("/transport", "layout");
}

export async function removeStopAction(form: FormData): Promise<void> {
  const actor = await requireActor();
  const routeId = text(form, "routeId");
  const result = await attempt(() => removeStop(actor, text(form, "stopId")));
  revalidatePath("/transport", "layout");
  if (!result.ok) redirect(`/transport/routes/${routeId}?error=${encodeURIComponent(result.error)}`);
}

export async function assignPupilAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() => assignPupil(actor, { pupil: text(form, "pupil"), stopId: text(form, "stopId"), effectiveOn: text(form, "effectiveOn") }));
  if (!result.ok) return { error: result.error };
  return done(["Pupil assigned. The zone fee goes on the next invoice issued.", result.value.warning].filter(Boolean).join(" "));
}

export async function endAssignmentAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() => endAssignment(actor, text(form, "assignmentId"), text(form, "endedOn")));
  return result.ok ? done("Taken off the bus.") : { error: result.error };
}

export async function addMidTermChangeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    addMidTermChange(actor, {
      pupil: text(form, "pupil"),
      kind: text(form, "kind"),
      effectiveOn: text(form, "effectiveOn"),
      direction: text(form, "direction"),
      amount: text(form, "amount"),
      reason: text(form, "reason"),
    }),
  );
  return result.ok ? done("Adjustment saved on the invoice.") : { error: result.error };
}
