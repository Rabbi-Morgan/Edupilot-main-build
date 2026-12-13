"use server";
// "My signature" (S22): saves the PNG the browser drew or loaded.
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { saveMySignature } from "./service";

export async function saveSignatureAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const file = form.get("signature");
  const image = file instanceof File ? Buffer.from(await file.arrayBuffer()) : Buffer.alloc(0);
  try {
    await saveMySignature(actor, image);
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  revalidatePath("/account/signature");
  return { message: "Signature saved." };
}
