"use server";
// Server actions for admissions. Staff actions find the signed-in person and hand over to a
// service, which checks the permission (assertCan) itself. The public form has no person:
// its service checks that the school's form is switched on instead.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import {
  admitApplication,
  createApplication,
  declineApplication,
  reopenApplication,
  saveAssessment,
  scheduleTest,
  updateApplication,
} from "./applications";
import { applicationFromForm } from "./input";
import { submitOnlineApplication } from "./public";
import { saveAdmissionSettings } from "./settings";

export type AdmissionFormState = { error?: string; done?: boolean };

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function run(work: () => Promise<unknown>): Promise<AdmissionFormState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  revalidatePath("/admissions", "layout");
  return { done: true };
}

export async function createApplicationAction(_prev: AdmissionFormState, form: FormData): Promise<AdmissionFormState> {
  const actor = await requireActor();
  let id = "";
  const result = await run(async () => {
    id = (await createApplication(actor, applicationFromForm(form))).id;
  });
  if (result.done) redirect(`/admissions/${id}?created=1`);
  return result;
}

export async function updateApplicationAction(_prev: AdmissionFormState, form: FormData): Promise<AdmissionFormState> {
  const actor = await requireActor();
  const id = text(form, "applicationId");
  const result = await run(() => updateApplication(actor, id, applicationFromForm(form)));
  if (result.done) redirect(`/admissions/${id}`);
  return result;
}

export async function scheduleTestAction(_prev: AdmissionFormState, form: FormData): Promise<AdmissionFormState> {
  const actor = await requireActor();
  return run(() => scheduleTest(actor, text(form, "applicationId"), text(form, "testAt")));
}

export async function saveAssessmentAction(_prev: AdmissionFormState, form: FormData): Promise<AdmissionFormState> {
  const actor = await requireActor();
  return run(() =>
    saveAssessment(actor, text(form, "applicationId"), { testResult: text(form, "testResult"), notes: text(form, "notes") }),
  );
}

export async function admitApplicationAction(_prev: AdmissionFormState, form: FormData): Promise<AdmissionFormState> {
  const actor = await requireActor();
  const result = await run(() =>
    admitApplication(actor, text(form, "applicationId"), {
      classArmId: text(form, "classArmId"),
      admissionDate: text(form, "admissionDate"),
    }),
  );
  if (result.done) revalidatePath("/pupils", "layout");
  return result;
}

export async function declineApplicationAction(_prev: AdmissionFormState, form: FormData): Promise<AdmissionFormState> {
  const actor = await requireActor();
  return run(() => declineApplication(actor, text(form, "applicationId"), text(form, "reason")));
}

export async function reopenApplicationAction(applicationId: string): Promise<AdmissionFormState> {
  const actor = await requireActor();
  return run(() => reopenApplication(actor, applicationId));
}

export async function saveAdmissionSettingsAction(_prev: AdmissionFormState, form: FormData): Promise<AdmissionFormState> {
  const actor = await requireActor();
  return run(() => saveAdmissionSettings(actor, { open: form.get("open") === "on", intro: text(form, "intro") }));
}

// The public form. Not signed in: the school comes from the link (/apply/<slug>).
export async function submitApplicationAction(_prev: AdmissionFormState, form: FormData): Promise<AdmissionFormState> {
  const slug = text(form, "slug");
  let reference = "";
  try {
    reference = (await submitOnlineApplication(slug, applicationFromForm(form), text(form, "website"))).reference;
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
  redirect(`/apply/${slug}/done?ref=${encodeURIComponent(reference)}`);
}
