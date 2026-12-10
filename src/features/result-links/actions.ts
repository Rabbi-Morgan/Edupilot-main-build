"use server";
// Server actions for result links. Staff actions find the signed-in person and hand over to a
// service that checks the permission itself. The digits action is the public viewer's: no
// sign-in, the token is the key (viewer.ts).
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { getEnv } from "@/config/env";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { clientIp } from "@/features/operations/client-ip";
import { hit, LIMITS } from "@/features/operations/rate-limit";
import { InputError } from "@/lib/input-error";
import { createResultLinks, reissueResultLink, revokeResultLink, shareResultLink, unlockResultLink } from "./links";
import { PASS_COOKIE, PASS_MINUTES } from "./rules";
import { checkLinkDigits } from "./viewer";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function attempt<T>(work: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { ok: false, error: error.message };
    throw error;
  }
}

export async function createResultLinksAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const termId = text(form, "termId");
  const result = await attempt(() => createResultLinks(actor, { armId: text(form, "armId"), termId, expiresOn: text(form, "expiresOn") }));
  if (!result.ok) return { error: result.error };
  revalidatePath("/results/links");
  redirect(`/results/links?term=${termId}&created=${result.value.created}&had=${result.value.alreadyHad}`);
}

export async function revokeResultLinkAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const id = text(form, "linkId");
  const result = await attempt(() => revokeResultLink(actor, id));
  if (!result.ok) return { error: result.error };
  revalidatePath(`/results/links/${id}`);
  return { message: "Link revoked. It no longer opens." };
}

export async function unlockResultLinkAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const id = text(form, "linkId");
  const result = await attempt(() => unlockResultLink(actor, id));
  if (!result.ok) return { error: result.error };
  revalidatePath(`/results/links/${id}`);
  return { message: "Link unlocked. The parent has 5 attempts again." };
}

export async function reissueResultLinkAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await attempt(() => reissueResultLink(actor, text(form, "linkId"), text(form, "expiresOn")));
  if (!result.ok) return { error: result.error };
  revalidatePath("/results/links");
  redirect(`/results/links/${result.value}?reissued=1`);
}

// Logs the send, then opens WhatsApp with the guardian's number and the message ready.
export async function shareResultLinkAction(form: FormData): Promise<void> {
  const actor = await requireActor();
  const id = text(form, "linkId");
  const result = await attempt(() => shareResultLink(actor, id, text(form, "guardianId")));
  if (!result.ok) redirect(`/results/links/${id}?error=${encodeURIComponent(result.error)}`);
  redirect(result.value);
}

// Public: the last-four-digits check on /r/<token>.
export async function checkLinkDigitsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const token = text(form, "token");
  // S17: each link locks after 5 wrong tries; this also stops one network trying many links.
  if (!(await hit(LIMITS.resultLinkDigitsPerIp, await clientIp()))) return { error: "Too many tries. Please wait an hour and try again." };
  const result = await checkLinkDigits(token, text(form, "digits"));
  if (!result.ok) return { error: result.error };
  (await cookies()).set(PASS_COOKIE, result.pass, {
    httpOnly: true,
    sameSite: "lax",
    secure: getEnv().IS_PRODUCTION,
    path: "/r",
    maxAge: PASS_MINUTES * 60,
  });
  redirect(`/r/${token}`);
}
