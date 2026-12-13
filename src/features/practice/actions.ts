"use server";
// Server actions for Edupilot Practice. Each finds who is signed in (practice cookie, or the
// school app's parent for "Open Practice") and hands over to a service that checks the rest.
import { practiceOrigin } from "@/features/school-address/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { requireActor } from "@/features/auth/current-user";
import { sendEmail } from "@/features/email/send";
import { ForbiddenError } from "@/features/permissions/actor";
import { NotYourChildError } from "@/features/portal/children";
import { InputError } from "@/lib/input-error";
import { chooseFormat, endPracticeSession, requestReset, resetPassword, RESET_MINUTES, signIn, signUp } from "./accounts";
import { closeReports, saveQuestion, setImage, setStatus } from "./bank";
import { savePassage, saveFormat } from "./catalogue";
import { checkImport, runImport, type ImportCheck, type ImportResult } from "./import";
import { answerQuestion, flagQuestion } from "./learn";
import { NotEditorError } from "./rules";
import { openPracticeForChild, setSchoolLink } from "./school-link";
import { clearPracticeCookie, readPracticeCookie, requireEditor, requirePracticeUser, setPracticeCookie } from "./session";
import type { QuestionStatus } from "@/db/schema";
import { clientIp } from "@/features/operations/client-ip";
import { assertWithinLimit, hit, LIMITS } from "@/features/operations/rate-limit";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function attempt<T>(work: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof InputError || error instanceof NotEditorError || error instanceof ForbiddenError || error instanceof NotYourChildError) {
      return { ok: false, error: error.message };
    }
    throw error;
  }
}

// ---- Signing in (Figma Q01) ----

export async function signUpAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    await assertWithinLimit(LIMITS.practiceSignUpPerIp, await clientIp());
    return signUp({ fullName: text(form, "fullName"), email: text(form, "email"), password: text(form, "password") });
  });
  if (!result.ok) return { error: result.error };
  await setPracticeCookie(result.value);
  redirect("/practice");
}

export async function signInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    await assertWithinLimit(LIMITS.practiceSignInPerIp, await clientIp());
    return signIn({ email: text(form, "email"), password: text(form, "password") });
  });
  if (!result.ok) return { error: result.error };
  await setPracticeCookie(result.value);
  redirect("/practice");
}

export async function signOutAction(): Promise<void> {
  await endPracticeSession(await readPracticeCookie());
  await clearPracticeCookie();
  redirect("/practice/sign-in");
}

export async function forgotAction(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await hit(LIMITS.practiceResetPerIp, await clientIp()))) return { error: "Too many tries. Please wait an hour and try again." };
  const reset = await requestReset(text(form, "email"));
  if (reset) {
    const link = `${practiceOrigin()}/practice/reset?token=${reset.token}`;
    await sendEmail({
      to: reset.to,
      subject: "Reset your Edupilot Practice password",
      text: `Hello ${reset.name},\n\nUse this link to choose a new password:\n${link}\n\nThe link works once and expires after ${RESET_MINUTES} minutes.\nIf you did not ask for this, you can ignore this email.`,
      html: `<p>Hello ${escapeHtml(reset.name)},</p><p><a href="${link}">Choose a new password</a></p><p>The link works once and expires after ${RESET_MINUTES} minutes. If you did not ask for this, you can ignore this email.</p>`,
    });
  }
  // The same reply either way, so nobody can find out who has an account.
  return { message: "If that email has an account, a reset link is on its way. Check your inbox." };
}

export async function resetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await attempt(() => resetPassword(text(form, "token"), text(form, "password")));
  if (!result.ok) return { error: result.error };
  await setPracticeCookie(result.value);
  redirect("/practice");
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

// ---- The parent portal's "Practice" button (owner's choice, S15) ----

// Returns the one-time link; the button then opens it as a real page load. (Redirecting from
// the action would make Next.js fetch the link on the server, spending it there.)
export async function openPracticeAction(childId: string): Promise<{ url?: string; error?: string }> {
  const actor = await requireActor();
  const result = await attempt(() => openPracticeForChild(actor, childId));
  return result.ok ? { url: result.value } : { error: result.error };
}

// ---- Practice mode (Figma Q02, Q03) ----

export async function chooseFormatAction(form: FormData): Promise<void> {
  const user = await requirePracticeUser();
  await chooseFormat(user, text(form, "formatId"));
  redirect("/practice");
}

function learnUrl(form: FormData, extra: Record<string, string>): string {
  const params = new URLSearchParams({ subject: text(form, "subject"), topic: text(form, "topic"), ...extra });
  return `/practice/learn?${params}`;
}

export async function answerAction(form: FormData): Promise<void> {
  const user = await requirePracticeUser();
  const id = text(form, "questionId");
  const chosen = text(form, "type") === "fill_in" ? text(form, "typed") : form.getAll("option").map((v) => Number(v));
  const result = await attempt(() => answerQuestion(user, id, chosen));
  if (!result.ok) redirect(learnUrl(form, { error: result.error }));
  redirect(learnUrl(form, { q: id }));
}

export async function flagAction(form: FormData): Promise<void> {
  const user = await requirePracticeUser();
  const id = text(form, "questionId");
  const result = await attempt(() => flagQuestion(user, id));
  redirect(learnUrl(form, result.ok ? { q: id, flagged: "1" } : { error: result.error }));
}

// ---- The practice team (Figma Q07–Q09, Q12) ----

function questionInput(form: FormData) {
  return {
    formatId: text(form, "formatId"),
    passageId: text(form, "passageId"),
    subject: text(form, "subject"),
    topic: text(form, "topic"),
    level: text(form, "level"),
    type: text(form, "type"),
    stem: text(form, "stem"),
    options: ["a", "b", "c", "d", "e"].map((l) => text(form, `option_${l}`)),
    answer: text(form, "answer"),
    explanation: text(form, "explanation"),
  };
}

export async function saveQuestionAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditor();
  const id = text(form, "id") || null;
  const result = await attempt(() => saveQuestion(user, id, questionInput(form)));
  if (!result.ok) return { error: result.error };
  revalidatePath("/practice/team", "layout");
  if (!id) redirect(`/practice/team/questions/${result.value}?saved=1`);
  return { message: "Saved." };
}

export async function setStatusAction(form: FormData): Promise<void> {
  const user = await requireEditor();
  const id = text(form, "id");
  await setStatus(user, id, text(form, "status") as QuestionStatus);
  revalidatePath("/practice/team", "layout");
  redirect(`/practice/team/questions/${id}`);
}

export async function closeReportsAction(form: FormData): Promise<void> {
  const user = await requireEditor();
  const id = text(form, "id");
  await closeReports(user, id);
  revalidatePath("/practice/team", "layout");
  redirect(`/practice/team/questions/${id}`);
}

export async function imageAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditor();
  const id = text(form, "id");
  const file = form.get("image");
  const remove = text(form, "remove") === "1";
  if (!remove && (!(file instanceof File) || file.size === 0)) return { error: "Choose a PNG or JPEG picture." };
  const image = remove || !(file instanceof File) ? null : { bytes: Buffer.from(await file.arrayBuffer()), type: file.type };
  const result = await attempt(() => setImage(user, id, image));
  if (!result.ok) return { error: result.error };
  revalidatePath(`/practice/team/questions/${id}`);
  return { message: remove ? "Picture removed." : "Picture saved." };
}

export async function saveFormatAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditor();
  const result = await attempt(() =>
    saveFormat(user, text(form, "id") || null, { name: text(form, "name"), category: text(form, "category"), forClass: text(form, "forClass") }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/practice/team/formats");
  return { message: "Saved." };
}

export async function savePassageAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditor();
  const result = await attempt(() => savePassage(user, text(form, "id") || null, { title: text(form, "title"), body: text(form, "body") }));
  if (!result.ok) return { error: result.error };
  revalidatePath("/practice/team/passages");
  return { message: "Saved." };
}

export type ImportState = { error?: string; fileName?: string; csv?: string; check?: Omit<ImportCheck, "ready">; result?: ImportResult };

export async function checkImportAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const user = await requireEditor();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file." };
  if (!file.name.toLowerCase().endsWith(".csv")) return { error: "Upload a .csv file. In Excel: File → Save as → CSV UTF-8." };
  const csv = await file.text();
  const result = await attempt(() => checkImport(user, csv));
  if (!result.ok) return { error: result.error };
  // The ready questions stay on the server: the page only needs the row results.
  const { ready: _ready, ...check } = result.value;
  void _ready;
  return { fileName: file.name, csv, check };
}

export async function runImportAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const user = await requireEditor();
  const csv = text(form, "csv");
  const fileName = text(form, "fileName");
  const result = await attempt(() => runImport(user, csv, fileName));
  if (!result.ok) return { error: result.error, fileName, csv };
  revalidatePath("/practice/team", "layout");
  return { fileName, result: result.value };
}

export async function schoolLinkAction(form: FormData): Promise<void> {
  const user = await requireEditor();
  await setSchoolLink(user, text(form, "schoolId"), text(form, "open") === "1");
  revalidatePath("/practice/team/schools");
}
