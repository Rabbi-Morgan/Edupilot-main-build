"use server";
// Server actions for results. Each finds the signed-in person and hands over to a service,
// which checks the permission itself.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { approveAllComplete, approveClass, reopenClass } from "./approval";
import { saveComments } from "./comments";
import { saveScheme } from "./schemes";
import { saveSheet, type SheetRowInput } from "./sheets";

export type ResultsFormState = { error?: string };

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const all = (form: FormData, key: string) => form.getAll(key).map(String);

async function attempt(work: () => Promise<unknown>): Promise<string | null> {
  try {
    await work();
    return null;
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return error.message;
    throw error;
  }
}

// The grid names its fields "mark.<pupilId>.<componentKey>", "level.<pupilId>" and
// "comment.<pupilId>"; one hidden "pupil" field per row keeps the order.
function sheetRows(form: FormData): SheetRowInput[] {
  return all(form, "pupil").map((pupilId) => {
    const marks: Record<string, string> = {};
    for (const [name, value] of form.entries()) {
      const prefix = `mark.${pupilId}.`;
      if (name.startsWith(prefix)) marks[name.slice(prefix.length)] = String(value);
    }
    return { pupilId, marks, rubricLevel: text(form, `level.${pupilId}`), comment: text(form, `comment.${pupilId}`) };
  });
}

export async function saveSheetAction(_prev: ResultsFormState, form: FormData): Promise<ResultsFormState> {
  const actor = await requireActor();
  const armId = text(form, "armId");
  const subjectId = text(form, "subjectId");
  const submit = text(form, "intent") === "submit";
  const error = await attempt(() => saveSheet(actor, { armId, subjectId, rows: sheetRows(form), submit }));
  if (error) return { error };
  revalidatePath("/results", "layout");
  redirect(`/results/entry?arm=${armId}&subject=${subjectId}&saved=${submit ? "submitted" : "draft"}`);
}

export async function saveCommentsAction(_prev: ResultsFormState, form: FormData): Promise<ResultsFormState> {
  const actor = await requireActor();
  const armId = text(form, "armId");
  const field = text(form, "field") === "headComment" ? "headComment" : "classTeacherComment";
  const comments = all(form, "pupil").map((pupilId) => ({ pupilId, comment: text(form, `comment.${pupilId}`) }));
  const error = await attempt(() => saveComments(actor, { armId, field, comments }));
  if (error) return { error };
  revalidatePath("/results", "layout");
  const page = field === "headComment" ? `/results/approval/${armId}/head-comments` : `/results/class-comment?arm=${armId}`;
  redirect(`${page}${page.includes("?") ? "&" : "?"}saved=1`);
}

export async function approveClassAction(_prev: ResultsFormState, form: FormData): Promise<ResultsFormState> {
  const actor = await requireActor();
  const armId = text(form, "armId");
  const error = await attempt(() => approveClass(actor, armId));
  if (error) return { error };
  revalidatePath("/results", "layout");
  redirect(`/results/approval/${armId}?saved=approved`);
}

export async function approveAllAction(): Promise<ResultsFormState> {
  const actor = await requireActor();
  let count = 0;
  const error = await attempt(async () => {
    count = await approveAllComplete(actor);
  });
  if (error) return { error };
  revalidatePath("/results", "layout");
  redirect(`/results/approval?approved=${count}`);
}

export async function reopenClassAction(_prev: ResultsFormState, form: FormData): Promise<ResultsFormState> {
  const actor = await requireActor();
  const armId = text(form, "armId");
  const error = await attempt(() => reopenClass(actor, armId, text(form, "reason")));
  if (error) return { error };
  revalidatePath("/results", "layout");
  redirect(`/results/approval/${armId}?saved=reopened`);
}

export async function saveSchemeAction(_prev: ResultsFormState, form: FormData): Promise<ResultsFormState> {
  const actor = await requireActor();
  const level = text(form, "level");
  const keys = all(form, "componentKey");
  const names = all(form, "componentName");
  const maxes = all(form, "componentMax");
  const grades = all(form, "grade");
  const froms = all(form, "from");
  const tos = all(form, "to");
  const remarks = all(form, "remark");
  const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
  const error = await attempt(() =>
    saveScheme(actor, level, {
      components: names.map((name, i) => ({ key: keys[i] ?? "", name, max: num(maxes[i] ?? "") })),
      bands: grades.map((grade, i) => ({ grade, minScore: num(froms[i] ?? ""), maxScore: num(tos[i] ?? ""), remark: remarks[i] ?? "" })),
      passMark: num(text(form, "passMark")),
    }),
  );
  if (error) return { error };
  revalidatePath("/results", "layout");
  redirect(`/results/schemes?saved=${level}`);
}
