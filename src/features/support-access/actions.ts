"use server";
// Server actions for Access → Support access (S24). The service checks users.manage.
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { declineSupport, endSupportGrant, grantSupport } from "./service";

export async function decideSupportAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const id = String(form.get("grantId") ?? "");
  const kind = String(form.get("kind") ?? "");
  try {
    if (kind === "grant") await grantSupport(actor, id);
    else if (kind === "decline") await declineSupport(actor, id);
    else await endSupportGrant(actor, id);
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  revalidatePath("/access/support");
  return { message: kind === "grant" ? "Access granted." : kind === "decline" ? "Request declined." : "Access ended." };
}
