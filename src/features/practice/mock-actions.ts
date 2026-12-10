"use server";
// Server actions for mock exams and codes (S16). Each finds who is signed in to Practice and
// hands over to a service that checks the rest.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { assertWithinLimit, LIMITS } from "@/features/operations/rate-limit";
import { InputError } from "@/lib/input-error";
import { recordTabLeave, saveAnswer, startAttempt, submitAttempt } from "./attempts";
import { createBatch, redeemCode, revokeBatch, type Redeemed } from "./codes";
import { buildMock, deleteMock, setMockStatus } from "./mocks";
import { NotEditorError } from "./rules";
import { requireEditor, requirePracticeUser } from "./session";
import type { MockStatus } from "@/db/schema";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function attempt<T>(work: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof InputError || error instanceof NotEditorError) return { ok: false, error: error.message };
    throw error;
  }
}

// ---- Learners (Figma Q02, Q04, Q06) ----

export type RedeemState = { error?: string; redeemed?: Redeemed };

export async function redeemAction(_prev: RedeemState, form: FormData): Promise<RedeemState> {
  const user = await requirePracticeUser();
  const result = await attempt(async () => {
    // S17: codes cannot be guessed one after another.
    await assertWithinLimit(LIMITS.redeemPerAccount, user.id);
    return redeemCode(user, text(form, "code"));
  });
  if (!result.ok) return { error: result.error };
  revalidatePath("/practice", "layout");
  return { redeemed: result.value };
}

export async function startMockAction(form: FormData): Promise<void> {
  const user = await requirePracticeUser();
  const result = await attempt(() => startAttempt(user, text(form, "mockId")));
  if (!result.ok) redirect(`/practice/mocks?error=${encodeURIComponent(result.error)}`);
  redirect(`/practice/exam/${result.value}`);
}

// One form on the exam page: every button saves the answer on screen, then goes where it
// says ("go" = a question number, "flag" to switch the review flag, or "submit").
export async function examAction(form: FormData): Promise<void> {
  const user = await requirePracticeUser();
  const attemptId = text(form, "attemptId");
  const position = Number(text(form, "position")) || 1;
  const go = text(form, "go");
  const typed = text(form, "type") === "fill_in";
  const chosen = typed ? text(form, "typed") : form.getAll("option").map((v) => Number(v));
  const flagged = (text(form, "flagged") === "1") !== (go === "flag");
  const saved = await attempt(() => saveAnswer(user, attemptId, text(form, "questionId"), chosen, flagged));
  if (!saved.ok) redirect(`/practice/exam/${attemptId}?n=${position}&error=${encodeURIComponent(saved.error)}`);
  // true = the time was already up and the mock has been submitted.
  if (saved.value || go === "submit") {
    await submitAttempt(user, attemptId);
    redirect(`/practice/results/${attemptId}`);
  }
  redirect(`/practice/exam/${attemptId}?n=${go === "flag" ? position : Number(go) || position}`);
}

// Called by the exam page when the pupil leaves the tab. Returns the count to show.
export async function tabLeaveAction(attemptId: string): Promise<number> {
  const user = await requirePracticeUser();
  return recordTabLeave(user, attemptId);
}

// ---- The practice team (mock builder, Figma Q10 codes) ----

export async function buildMockAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditor();
  const result = await attempt(() =>
    buildMock(user, { formatId: text(form, "formatId"), subject: text(form, "subject"), title: text(form, "title"), questions: text(form, "questions"), minutes: text(form, "minutes") }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/practice/team/mocks");
  return { message: "Mock built as a draft. Check it, then make it live." };
}

export async function mockStatusAction(form: FormData): Promise<void> {
  const user = await requireEditor();
  const result = await attempt(() => setMockStatus(user, text(form, "id"), text(form, "status") as MockStatus));
  revalidatePath("/practice/team/mocks");
  redirect(result.ok ? "/practice/team/mocks" : `/practice/team/mocks?error=${encodeURIComponent(result.error)}`);
}

export async function deleteMockAction(form: FormData): Promise<void> {
  const user = await requireEditor();
  const result = await attempt(() => deleteMock(user, text(form, "id")));
  revalidatePath("/practice/team/mocks");
  redirect(result.ok ? "/practice/team/mocks" : `/practice/team/mocks?error=${encodeURIComponent(result.error)}`);
}

export type BatchState = { error?: string; name?: string; codes?: string[] };

export async function createBatchAction(_prev: BatchState, form: FormData): Promise<BatchState> {
  const user = await requireEditor();
  const result = await attempt(() =>
    createBatch(user, {
      name: text(form, "name"),
      formatId: text(form, "formatId"),
      schoolId: text(form, "schoolId"),
      label: text(form, "label"),
      count: text(form, "count"),
      validUntil: text(form, "validUntil"),
    }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/practice/team/codes");
  return result.value;
}

export async function revokeBatchAction(form: FormData): Promise<void> {
  const user = await requireEditor();
  await revokeBatch(user, text(form, "id"));
  revalidatePath("/practice/team/codes");
}
