"use server";
// Server actions for fees. Each finds the signed-in person and hands over to a service, which
// checks the permission (assertCan) itself.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { addAdjustment, overrideFeeBlock, setInstalmentPlan } from "./adjustments";
import { issueInvoices } from "./invoices";
import { saveFeeItem, saveFeeSettings } from "./items";
import { confirmPayment, recordPayment, rejectPayment, reversePayment } from "./payments";

export type FeeFormState = { error?: string; message?: string };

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

export async function saveFeeItemAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const id = text(form, "id") || null;
  const result = await attempt(() =>
    saveFeeItem(actor, id, {
      name: text(form, "name"),
      category: text(form, "category"),
      amount: text(form, "amount"),
      blocksAccess: form.get("blocksAccess") === "on",
      appliesTo: text(form, "appliesTo"),
      levels: form.getAll("levels").map(String),
      classIds: form.getAll("classIds").map(String),
      pupilIds: text(form, "pupilIds"),
      schedule: text(form, "schedule"),
      allowInstalments: form.get("allowInstalments") === "on",
      status: text(form, "status"),
    }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/fees", "layout");
  redirect("/fees/items?saved=1");
}

export async function saveFeeSettingsAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const result = await attempt(() => saveFeeSettings(actor, { weeks: text(form, "weeks"), dueDays: text(form, "dueDays") }));
  if (!result.ok) return { error: result.error };
  revalidatePath("/fees", "layout");
  return { message: "Fee settings saved." };
}

export async function issueInvoicesAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const result = await attempt(() => issueInvoices(actor, text(form, "termId")));
  if (!result.ok) return { error: result.error };
  revalidatePath("/fees", "layout");
  const { issued, alreadyHad, nothingToBill } = result.value;
  const parts = [`${issued} invoice${issued === 1 ? "" : "s"} issued.`];
  if (alreadyHad) parts.push(`${alreadyHad} pupil${alreadyHad === 1 ? " already had one" : "s already had one"}.`);
  if (nothingToBill) parts.push(`${nothingToBill} pupil${nothingToBill === 1 ? " has" : "s have"} no fee item that applies.`);
  return { message: parts.join(" ") };
}

// The forms on one invoice page all come back to it.
function backToInvoice(form: FormData, saved: string): never {
  const invoiceId = text(form, "invoiceId");
  revalidatePath("/fees", "layout");
  redirect(`/fees/invoices/${invoiceId}?saved=${saved}`);
}

export async function recordPaymentAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    recordPayment(actor, {
      invoiceId: text(form, "invoiceId"),
      reference: text(form, "reference"),
      amount: text(form, "amount"),
      transferDate: text(form, "transferDate"),
    }),
  );
  if (!result.ok) return { error: result.error };
  backToInvoice(form, "recorded");
}

// Used on the invoice page and on the "To confirm" panel of the overview; `back` says where.
export async function confirmPaymentAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const result = await attempt(() => confirmPayment(actor, { paymentId: text(form, "paymentId"), amount: text(form, "amount") }));
  if (!result.ok) return { error: result.error };
  if (text(form, "back") === "overview") {
    revalidatePath("/fees", "layout");
    redirect(`/fees?tab=confirm&saved=${encodeURIComponent(result.value)}`);
  }
  backToInvoice(form, "confirmed");
}

export async function rejectPaymentAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const result = await attempt(() => rejectPayment(actor, { paymentId: text(form, "paymentId"), reason: text(form, "reason") }));
  if (!result.ok) return { error: result.error };
  if (text(form, "back") === "overview") {
    revalidatePath("/fees", "layout");
    redirect("/fees?tab=confirm&saved=rejected");
  }
  backToInvoice(form, "rejected");
}

export async function reversePaymentAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const result = await attempt(() => reversePayment(actor, { paymentId: text(form, "paymentId"), reason: text(form, "reason") }));
  if (!result.ok) return { error: result.error };
  backToInvoice(form, "reversed");
}

export async function addAdjustmentAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    addAdjustment(actor, {
      invoiceId: text(form, "invoiceId"),
      lineId: text(form, "lineId"),
      type: text(form, "type"),
      amount: text(form, "amount"),
      reason: text(form, "reason"),
    }),
  );
  if (!result.ok) return { error: result.error };
  backToInvoice(form, "adjusted");
}

export async function setInstalmentPlanAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    setInstalmentPlan(actor, {
      invoiceId: text(form, "invoiceId"),
      dates: form.getAll("dueOn").map(String),
      amounts: form.getAll("amount").map(String),
    }),
  );
  if (!result.ok) return { error: result.error };
  backToInvoice(form, "plan");
}

export async function overrideFeeBlockAction(_prev: FeeFormState, form: FormData): Promise<FeeFormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    overrideFeeBlock(actor, { pupilId: text(form, "pupilId"), reason: text(form, "reason"), expiresOn: text(form, "expiresOn") }),
  );
  if (!result.ok) return { error: result.error };
  backToInvoice(form, "override");
}
