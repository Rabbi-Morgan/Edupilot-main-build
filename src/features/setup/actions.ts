"use server";
// Server actions for the School setup pages. Each one finds the signed-in person and
// hands over to a service, which checks "Manage school setup" (assertCan) itself.
import { revalidatePath } from "next/cache";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { addSubject, createClass, parseArms, removeSubject, updateClass } from "./classes";
import { saveGradeBands, saveRubricLevels } from "./grading";
import { setNotificationSwitch } from "./notifications";
import { removeLogo, setLogo, updateProfile } from "./profile";
import { SetupInputError } from "./shared";
import { closeTerm, createSession, openTerm, updateTermDates } from "./terms";

export type SetupFormState = { error?: string; done?: boolean };

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

// Runs a change and turns the errors a person should see into a message.
// Anything else is a bug and should fail loudly.
async function run(work: () => Promise<unknown>): Promise<SetupFormState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof SetupInputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  // The theme, school name and term chip appear on every signed-in page.
  revalidatePath("/", "layout");
  return { done: true };
}

export async function saveProfileAction(_prev: SetupFormState, form: FormData): Promise<SetupFormState> {
  const actor = await requireActor();
  return run(() =>
    updateProfile(actor, {
      name: text(form, "name"),
      shortName: text(form, "shortName"),
      motto: text(form, "motto"),
      headName: text(form, "headName"),
      schoolType: text(form, "schoolType"),
      address: text(form, "address"),
      phone: text(form, "phone"),
      email: text(form, "email"),
      website: text(form, "website"),
      theme: text(form, "theme"),
      bankName: text(form, "bankName"),
      bankAccountName: text(form, "bankAccountName"),
      bankAccountNumber: text(form, "bankAccountNumber"),
    }),
  );
}

export async function uploadLogoAction(_prev: SetupFormState, form: FormData): Promise<SetupFormState> {
  const actor = await requireActor();
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a logo file." };
  const bytes = Buffer.from(await file.arrayBuffer());
  return run(() => setLogo(actor, bytes));
}

export async function removeLogoAction(): Promise<SetupFormState> {
  const actor = await requireActor();
  return run(() => removeLogo(actor));
}

export async function createSessionAction(_prev: SetupFormState, form: FormData): Promise<SetupFormState> {
  const actor = await requireActor();
  return run(() =>
    createSession(actor, {
      name: text(form, "name"),
      terms: [1, 2, 3].map((n) => ({ opensOn: text(form, `opens${n}`), closesOn: text(form, `closes${n}`) })),
    }),
  );
}

export async function updateTermDatesAction(_prev: SetupFormState, form: FormData): Promise<SetupFormState> {
  const actor = await requireActor();
  return run(() =>
    updateTermDates(actor, text(form, "termId"), { opensOn: text(form, "opensOn"), closesOn: text(form, "closesOn") }),
  );
}

export async function openTermAction(termId: string): Promise<SetupFormState> {
  const actor = await requireActor();
  return run(() => openTerm(actor, termId));
}

export async function closeTermAction(termId: string): Promise<SetupFormState> {
  const actor = await requireActor();
  return run(() => closeTerm(actor, termId));
}

export async function saveClassAction(_prev: SetupFormState, form: FormData): Promise<SetupFormState> {
  const actor = await requireActor();
  const input = { name: text(form, "name"), level: text(form, "level"), arms: parseArms(text(form, "arms")) };
  const classId = text(form, "classId");
  return run(() => (classId ? updateClass(actor, classId, input) : createClass(actor, input)));
}

export async function addSubjectAction(_prev: SetupFormState, form: FormData): Promise<SetupFormState> {
  const actor = await requireActor();
  return run(() => addSubject(actor, { name: text(form, "name"), level: text(form, "level") }));
}

export async function removeSubjectAction(subjectId: string): Promise<SetupFormState> {
  const actor = await requireActor();
  return run(() => removeSubject(actor, subjectId));
}

export async function saveGradeBandsAction(_prev: SetupFormState, form: FormData): Promise<SetupFormState> {
  const actor = await requireActor();
  // Rows arrive as parallel lists: grade[], from[], to[], remark[].
  const grades = form.getAll("grade").map(String);
  const from = form.getAll("from").map(String);
  const to = form.getAll("to").map(String);
  const remarks = form.getAll("remark").map(String);
  const toNumber = (v: string) => (v.trim() === "" ? Number.NaN : Number(v));
  return run(() =>
    saveGradeBands(
      actor,
      grades.map((grade, i) => ({
        grade,
        minScore: toNumber(from[i] ?? ""),
        maxScore: toNumber(to[i] ?? ""),
        remark: remarks[i] ?? "",
      })),
    ),
  );
}

export async function saveRubricAction(_prev: SetupFormState, form: FormData): Promise<SetupFormState> {
  const actor = await requireActor();
  const labels = form.getAll("label").map(String);
  const meanings = form.getAll("meaning").map(String);
  return run(() => saveRubricLevels(actor, labels.map((label, i) => ({ label, meaning: meanings[i] ?? "" }))));
}

export async function setNotificationAction(input: { type: string; enabled: boolean }): Promise<SetupFormState> {
  const actor = await requireActor();
  return run(() => setNotificationSwitch(actor, input));
}
