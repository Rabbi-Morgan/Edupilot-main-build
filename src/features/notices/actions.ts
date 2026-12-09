"use server";
// Server actions for notices. Each finds the signed-in person and hands over to a service, which
// checks the permission (assertCan) itself.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { sendAbsenceNotices } from "./absence";
import { sendBroadcast } from "./broadcasts";
import { saveDeliverySettings } from "./channels";
import { retryMessage } from "./log";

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

export async function sendBroadcastAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    sendBroadcast(actor, {
      title: text(form, "title"),
      body: text(form, "body"),
      audience: text(form, "audience"),
      levels: form.getAll("levels").map(String),
      armIds: form.getAll("armIds").map(String),
      channels: form.getAll("channels").map(String),
    }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/notices", "layout");
  redirect(`/notices?sent=${result.value.parents}`);
}

export async function saveDeliverySettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    saveDeliverySettings(actor, {
      sms: form.get("sms") === "on",
      whatsapp: form.get("whatsapp") === "on",
      senderId: text(form, "senderId"),
      apiKey: text(form, "apiKey"),
      absenceSendAt: text(form, "absenceSendAt"),
    }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/setup/notifications");
  return { message: "Delivery settings saved." };
}

export async function sendAbsenceNoticesAction(): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() => sendAbsenceNotices(actor));
  if (!result.ok) return { error: result.error };
  revalidatePath("/attendance/absentees");
  return { message: result.value === 0 ? "Every absent pupil's family already has a message." : `${result.value} absence messages sent.` };
}

export async function retryMessageAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() => retryMessage(actor, text(form, "id")));
  if (!result.ok) return { error: result.error };
  revalidatePath("/notices/log");
  return { message: "Tried again. See the result in the list." };
}
