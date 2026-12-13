"use server";
// Server actions for pupils, guardians and import. Each finds the signed-in person and hands
// over to a service, which checks the permission (assertCan) itself.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { addGuardian, removeGuardian, updateGuardian } from "./families";
import { checkImport, runImport } from "./import";
import { createPupil, setPupilPhotoByFileName, setPupilPhoto, setPupilStatus, setPupilSubjects, updatePupil } from "./pupils";

export type PupilFormState = { error?: string; done?: boolean };

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function run(work: () => Promise<unknown>): Promise<PupilFormState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  revalidatePath("/pupils", "layout");
  return { done: true };
}

const pupilFields = (form: FormData) => ({
  firstName: text(form, "firstName"),
  lastName: text(form, "lastName"),
  dateOfBirth: text(form, "dateOfBirth"),
  gender: text(form, "gender"),
  classArmId: text(form, "classArmId"),
  admissionDate: text(form, "admissionDate"),
  homeAddress: text(form, "homeAddress"),
});

// Photo arrives as a 400 × 400 JPEG made in the browser (PhotoPicker), or nothing.
async function photoFrom(form: FormData): Promise<Buffer | null> {
  const file = form.get("photo");
  return file instanceof File && file.size > 0 ? Buffer.from(await file.arrayBuffer()) : null;
}

export async function createPupilAction(_prev: PupilFormState, form: FormData): Promise<PupilFormState> {
  const actor = await requireActor();
  let id = "";
  const result = await run(async () => {
    const photo = await photoFrom(form);
    const created = await createPupil(actor, {
      ...pupilFields(form),
      guardian: { fullName: text(form, "guardianName"), relationship: text(form, "guardianRelationship"), phone: text(form, "guardianPhone"), email: text(form, "guardianEmail") },
    });
    id = created.id;
    if (photo) await setPupilPhoto(actor, created.id, photo);
  });
  if (result.done) redirect(`/pupils/${id}?created=1`);
  return result;
}

export async function updatePupilAction(_prev: PupilFormState, form: FormData): Promise<PupilFormState> {
  const actor = await requireActor();
  const id = text(form, "pupilId");
  const result = await run(async () => {
    await updatePupil(actor, id, pupilFields(form));
    const photo = await photoFrom(form);
    if (photo) await setPupilPhoto(actor, id, photo);
    else if (text(form, "removePhoto") === "1") await setPupilPhoto(actor, id, null);
  });
  if (result.done) redirect(`/pupils/${id}`);
  return result;
}

export async function setPupilStatusAction(pupilId: string, status: "active" | "withdrawn"): Promise<PupilFormState> {
  const actor = await requireActor();
  return run(() => setPupilStatus(actor, pupilId, status));
}

export async function savePupilSubjectsAction(_prev: PupilFormState, form: FormData): Promise<PupilFormState> {
  const actor = await requireActor();
  return run(() => setPupilSubjects(actor, text(form, "pupilId"), form.getAll("subjectId").map(String)));
}

const guardianFields = (form: FormData) => ({
  fullName: text(form, "fullName"),
  relationship: text(form, "relationship"),
  phone: text(form, "phone"),
  email: text(form, "email"),
});

export async function saveGuardianAction(_prev: PupilFormState, form: FormData): Promise<PupilFormState> {
  const actor = await requireActor();
  const guardianId = text(form, "guardianId");
  return run(() =>
    guardianId
      ? updateGuardian(actor, guardianId, { ...guardianFields(form), isPrimary: form.get("isPrimary") === "on" })
      : addGuardian(actor, text(form, "familyId"), guardianFields(form)),
  );
}

export async function removeGuardianAction(guardianId: string): Promise<PupilFormState> {
  const actor = await requireActor();
  return run(() => removeGuardian(actor, guardianId));
}

export type ImportState = {
  error?: string;
  fileName?: string;
  csv?: string;
  check?: Awaited<ReturnType<typeof checkImport>>;
  result?: Awaited<ReturnType<typeof runImport>>;
};

// Step 2: read the file and report, without saving. The text goes back to the page so
// step 3 can send exactly the same file.
export async function checkImportAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const actor = await requireActor();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file." };
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return { error: "Upload a .csv file. In Excel: File → Save as → CSV UTF-8." };
  }
  const csv = await file.text();
  try {
    return { fileName: file.name, csv, check: await checkImport(actor, csv) };
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
}

export async function runImportAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const actor = await requireActor();
  const csv = text(form, "csv");
  const fileName = text(form, "fileName");
  try {
    const result = await runImport(actor, csv, fileName);
    revalidatePath("/pupils", "layout");
    return { fileName, result };
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message, fileName, csv };
    throw error;
  }
}

// S21 bulk photos: one photo per call (the browser sends them one after another, each already
// made 400 × 400 under 120 KB), named by School ID.
export type PhotoImportResult = { name?: string; error?: string };
export async function importPhotoAction(form: FormData): Promise<PhotoImportResult> {
  const actor = await requireActor();
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "No photo was sent." };
  try {
    const name = await setPupilPhotoByFileName(actor, text(form, "fileName"), Buffer.from(await file.arrayBuffer()));
    revalidatePath("/pupils", "layout");
    return { name };
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
}
