"use server";
// Server actions for attendance. Each finds the signed-in person and hands over to a service,
// which checks the permission (assertCan) itself.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { correctAttendance } from "./corrections";
import { lookupGateCode, recordGateScan, type GateFamily, type GateResult } from "./gate";
import { saveRegister } from "./register";
import { setAttendanceSettings } from "./settings";

export type AttendanceFormState = { error?: string; done?: boolean };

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

// The gate page calls these two directly (not as forms), so a scan needs no page reload.
export async function lookupGateAction(code: string): Promise<{ family?: GateFamily; error?: string }> {
  const actor = await requireActor();
  const result = await attempt(() => lookupGateCode(actor, code));
  return result.ok ? { family: result.value } : { error: result.error };
}

export async function recordGateScanAction(direction: "in" | "out", pupilIds: string[]): Promise<{ result?: GateResult; error?: string }> {
  const actor = await requireActor();
  const result = await attempt(() => recordGateScan(actor, { direction, pupilIds }));
  // No revalidatePath here: it would make Next re-render the gate page after every scan, a
  // second round trip the gate does not need (attendance pages read fresh data anyway).
  if (!result.ok) return { error: result.error };
  return { result: result.value };
}

export async function saveRegisterAction(_prev: AttendanceFormState, form: FormData): Promise<AttendanceFormState> {
  const actor = await requireActor();
  const armId = text(form, "armId");
  const part = text(form, "part");
  const confirm = text(form, "intent") === "confirm";
  const result = await attempt(() =>
    saveRegister(actor, {
      armId,
      part: part === "afternoon" ? "afternoon" : "morning",
      presentIds: form.getAll("present").map(String),
      confirm,
    }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/attendance", "layout");
  redirect(`/attendance/register?arm=${armId}&part=${part}&saved=${confirm ? "confirmed" : "draft"}`);
}

export async function correctAttendanceAction(_prev: AttendanceFormState, form: FormData): Promise<AttendanceFormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    correctAttendance(actor, {
      pupilId: text(form, "pupilId"),
      day: text(form, "day"),
      state: text(form, "state"),
      reason: text(form, "reason"),
    }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/attendance", "layout");
  redirect("/attendance/corrections?saved=1");
}

export async function saveAttendanceSettingsAction(_prev: AttendanceFormState, form: FormData): Promise<AttendanceFormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    setAttendanceSettings(actor, {
      timeZone: text(form, "timeZone"),
      lateAfter: text(form, "lateAfter"),
      dayEndsAt: text(form, "dayEndsAt"),
    }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { done: true };
}
