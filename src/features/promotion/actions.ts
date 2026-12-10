"use server";
// Server actions for promotion. Each finds the signed-in person and hands over to a service,
// which checks the permission (assertCan) itself.
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { applyPromotion, lockPromotion, undoPromotion } from "./apply";
import { makeProposal } from "./proposal";
import { confirmClass, setNextArm, setOutcome } from "./review";
import { saveLevelRule, saveStep } from "./settings";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

// InputError / ForbiddenError become a message on the screen; anything else is a real bug.
async function run(work: () => Promise<string>): Promise<FormState> {
  try {
    const message = await work();
    revalidatePath("/promotion", "layout");
    return { message };
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
}

export async function proposalAction(): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => `Proposal ready for ${(await makeProposal(actor)).pupils} pupils.`);
}

export async function outcomeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    await setOutcome(actor, { pupilId: text(form, "pupilId"), outcome: text(form, "outcome"), reason: text(form, "reason") });
    return "Saved.";
  });
}

export async function nextArmAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    await setNextArm(actor, { pupilId: text(form, "pupilId"), armId: text(form, "armId") });
    return "Arm saved.";
  });
}

export async function confirmClassAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    await confirmClass(actor, text(form, "armId"));
    return "Class confirmed.";
  });
}

export async function applyAction(): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    const c = await applyPromotion(actor);
    return `Done: ${c.promoted} promoted, ${c.repeated} repeating, ${c.graduated} graduated.`;
  });
}

export async function undoAction(): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    await undoPromotion(actor);
    return "Promotion undone. Every pupil is back in their class.";
  });
}

export async function lockAction(): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    await lockPromotion(actor);
    return "Promotion locked.";
  });
}

export async function levelRuleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    await saveLevelRule(actor, { level: text(form, "level"), passMark: text(form, "passMark"), requiredSubjectIds: form.getAll("required").map(String) });
    return "Rule saved. It applies when the proposal is next updated.";
  });
}

export async function stepAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  return run(async () => {
    await saveStep(actor, text(form, "classId"), text(form, "next"));
    return "Saved.";
  });
}
