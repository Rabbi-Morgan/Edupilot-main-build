"use server";
// Server actions for the parent portal. Each finds the signed-in parent and hands over to a
// service that checks the child is theirs.
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { claimPayment, updateMyContact } from "./account";
import { NotYourChildError } from "./children";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function attempt<T>(work: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError || error instanceof NotYourChildError) return { ok: false, error: error.message };
    throw error;
  }
}

export async function claimPaymentAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() =>
    claimPayment(actor, {
      childId: text(form, "childId"),
      invoiceId: text(form, "invoiceId"),
      reference: text(form, "reference"),
      amount: text(form, "amount"),
      transferDate: text(form, "transferDate"),
    }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/parent", "layout");
  return { message: "Thank you. The school will check the transfer and send your receipt once it is confirmed." };
}

export async function updateMyContactAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() => updateMyContact(actor, { phone: text(form, "phone"), email: text(form, "email") }));
  if (!result.ok) return { error: result.error };
  revalidatePath("/parent", "layout");
  return { message: result.value.changed ? "Saved. The school office has been told." : "Nothing changed." };
}
