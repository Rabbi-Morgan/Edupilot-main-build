"use server";
// Server actions for the Platform Console. Each one checks the console cookie on the server
// (requireOwner) before doing anything, so a hand-made POST without an owner session is refused
// like a hidden button. School accounts have no console cookie at all.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { linkUrl } from "@/features/auth/account-links";
import { clientIp } from "@/features/operations/client-ip";
import { assertWithinLimit, LIMITS } from "@/features/operations/rate-limit";
import { InputError } from "@/lib/input-error";
import { endOwnerSession, setOwnerPassword, signInOwner } from "./accounts";
import { FEATURES, type Features } from "@/features/school-features/rules";
import { assertOwnerRole } from "./accounts";
import { checkPupilFile } from "./onboarding-file";
import { checkSchoolFile, importSchools } from "./school-import";
import {
  addSchool,
  assertSlugFree,
  changeSchoolAddress,
  checkAdminStep,
  checkLicenceStep,
  checkLogo,
  checkSchoolStep,
  resendAdminInvitation,
  saveFeatures,
  setSchoolStatus,
  STATUS_LABEL,
} from "./schools";
import { readTable } from "./spreadsheet";
import { clearConsoleCookie, readConsoleCookie, requireOwner, requirePendingOwner, setConsoleCookie } from "./session";
import { confirmTwoStepSetup, passSecondStep } from "./two-step";

export type ConsoleFormState = { error?: string; message?: string };
export type TwoStepSetupState = ConsoleFormState & { recoveryCodes?: string[] };
export type AddSchoolState = ConsoleFormState & { added?: { schoolId: string; name: string; adminEmail: string; username: string; link: string } };

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function refusedOr<T>(work: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof InputError) return { ok: false, error: error.message };
    throw error;
  }
}

export async function consoleSignInAction(_prev: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const result = await refusedOr(async () => {
    await assertWithinLimit(LIMITS.consoleSignInPerIp, await clientIp());
    return signInOwner({ email: text(form, "email"), password: text(form, "password") });
  });
  if (!result.ok) return { error: result.error };
  await setConsoleCookie(result.value);
  // The password is only step one: the authenticator code comes next.
  redirect("/console/two-step");
}

export async function consoleSetPasswordAction(_prev: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const result = await refusedOr(async () => {
    await assertWithinLimit(LIMITS.consoleSignInPerIp, await clientIp());
    return setOwnerPassword(text(form, "token"), text(form, "password"), text(form, "confirm"));
  });
  if (!result.ok) return { error: result.error };
  await setConsoleCookie(result.value);
  // The password is only step one: the authenticator code comes next.
  redirect("/console/two-step");
}

export async function consoleSecondStepAction(_prev: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const pending = await requirePendingOwner();
  const result = await refusedOr(async () => {
    await assertWithinLimit(LIMITS.consoleSignInPerIp, await clientIp());
    await passSecondStep(pending, text(form, "code"));
  });
  if (!result.ok) return { error: result.error };
  redirect("/console/schools");
}

export async function consoleSetupTwoStepAction(_prev: TwoStepSetupState, form: FormData): Promise<TwoStepSetupState> {
  const pending = await requirePendingOwner();
  const result = await refusedOr(async () => {
    await assertWithinLimit(LIMITS.consoleSignInPerIp, await clientIp());
    return confirmTwoStepSetup(pending, text(form, "code"));
  });
  if (!result.ok) return { error: result.error };
  return { recoveryCodes: result.value };
}

export async function consoleSignOutAction(): Promise<void> {
  await endOwnerSession(await readConsoleCookie());
  await clearConsoleCookie();
  redirect("/console/sign-in");
}

// ---------------------------------------------------------------- Add school wizard (P01.1 to P01.5)

export type StepCheck = { ok: boolean; error?: string; pupilFile?: { name: string; rowsReady: number; rowsToFix: number; problems: { row: number; problem: string }[] } };

async function fileFrom(form: FormData, key: string): Promise<{ name: string; bytes: Buffer } | null> {
  const file = form.get(key);
  if (!(file instanceof File) || file.size === 0) return null;
  return { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) };
}

// Each step is checked on the server when the owner presses Continue. Nothing is saved.
async function stepSchool(form: FormData) {
  const school = checkSchoolStep({
    name: text(form, "name"),
    idPrefix: text(form, "idPrefix"),
    slug: text(form, "slug"),
    level: text(form, "level"),
    pupilsExpected: text(form, "pupilsExpected"),
    town: text(form, "town"),
    phone: text(form, "phone"),
  });
  await assertSlugFree(school.slug);
  const logo = await fileFrom(form, "logo");
  return { school, logo: logo ? checkLogo(logo.bytes) : null };
}

function stepLicence(form: FormData) {
  return {
    licence: checkLicenceStep({
      kind: text(form, "licenceKind"),
      yearOneEndsOn: text(form, "yearOneEndsOn"),
      licenceFee: text(form, "licenceFee"),
      maintenanceFee: text(form, "maintenanceFee"),
    }),
  };
}

function stepAdmin(form: FormData) {
  return {
    admin: checkAdminStep({
      firstName: text(form, "firstName"),
      lastName: text(form, "lastName"),
      email: text(form, "adminEmail"),
      phone: text(form, "adminPhone"),
      username: text(form, "username"),
    }),
  };
}

async function stepPupilFile(form: FormData) {
  const file = await fileFrom(form, "pupilFile");
  return { pupilFile: file ? { fileName: file.name, check: checkPupilFile(await readTable(file.name, file.bytes)) } : null };
}

export async function checkAddSchoolStepAction(form: FormData): Promise<StepCheck> {
  const owner = await requireOwner();
  const result = await refusedOr(async () => {
    assertOwnerRole(owner);
    const step = Number(text(form, "step"));
    if (step === 1) await stepSchool(form);
    if (step === 2) stepLicence(form);
    if (step === 3) stepAdmin(form);
    return step === 4 ? (await stepPupilFile(form)).pupilFile : null;
  });
  if (!result.ok) return { ok: false, error: result.error };
  const file = result.value;
  return {
    ok: true,
    pupilFile: file
      ? { name: file.fileName, rowsReady: file.check.rowsReady, rowsToFix: file.check.rowsToFix, problems: file.check.problems.slice(0, 10) }
      : undefined,
  };
}

// "Create school" on Review and create: every step is checked again, then saved in one go.
export async function createSchoolAction(_prev: AddSchoolState, form: FormData): Promise<AddSchoolState> {
  const owner = await requireOwner();
  const result = await refusedOr(async () => {
    const one = await stepSchool(form);
    const two = stepLicence(form);
    const three = stepAdmin(form);
    const four = await stepPupilFile(form);
    const added = await addSchool(owner, { school: one.school, logo: one.logo, licence: two.licence, admin: three.admin, pupilFile: four.pupilFile });
    return { added, school: one.school, admin: three.admin };
  });
  if (!result.ok) return { error: result.error };
  revalidatePath("/console/schools");
  const { added, school, admin } = result.value;
  return {
    message: "School created. The invitation email is on its way.",
    added: { schoolId: added.schoolId, name: school.name, adminEmail: admin.email, username: added.username, link: linkUrl("invitation", added.inviteToken, school.slug) },
  };
}

// ---------------------------------------------------------------- school page actions

const revalidateSchool = (schoolId: string) => {
  revalidatePath("/console/schools");
  revalidatePath(`/console/schools/${schoolId}`);
};

export async function setSchoolStatusAction(_prev: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const owner = await requireOwner();
  const schoolId = text(form, "schoolId");
  const result = await refusedOr(() =>
    setSchoolStatus(owner, schoolId, { status: text(form, "status"), graceEndsOn: text(form, "graceEndsOn"), reason: text(form, "reason") }),
  );
  if (!result.ok) return { error: result.error };
  revalidateSchool(schoolId);
  return { message: `Status saved: ${STATUS_LABEL[result.value]}. The Administrator has been emailed.` };
}

// S26: the Owner changes a school's web address.
export async function changeAddressAction(_prev: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const owner = await requireOwner();
  const schoolId = text(form, "schoolId");
  const result = await refusedOr(() => changeSchoolAddress(owner, schoolId, text(form, "slug")));
  if (!result.ok) return { error: result.error };
  revalidateSchool(schoolId);
  revalidatePath("/console/schools");
  return { message: `Saved: ${result.value}. The old address forwards for 90 days; the Administrators have been emailed.` };
}

export async function saveFeaturesAction(_prev: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const owner = await requireOwner();
  const schoolId = text(form, "schoolId");
  const features = Object.fromEntries(FEATURES.map((f) => [f.key, form.get(f.key) === "on"])) as Features;
  const result = await refusedOr(() => saveFeatures(owner, schoolId, features));
  if (!result.ok) return { error: result.error };
  revalidateSchool(schoolId);
  return { message: result.value === 0 ? "Nothing changed." : "Switches saved. The school sees the change at its next page." };
}

export type ResendState = ConsoleFormState & { link?: string };

export async function resendInvitationAction(_prev: ResendState, form: FormData): Promise<ResendState> {
  const owner = await requireOwner();
  const schoolId = text(form, "schoolId");
  const result = await refusedOr(() => resendAdminInvitation(owner, schoolId));
  if (!result.ok) return { error: result.error };
  revalidateSchool(schoolId);
  return { message: `A new invitation is on its way to ${result.value.email}. The old link no longer works.`, link: linkUrl("invitation", result.value.token, result.value.slug) };
}

// ---------------------------------------------------------------- Import schools (P01.9)

export type ImportSchoolsState = ConsoleFormState & {
  fileName?: string;
  rows?: { row: number; name: string; slug: string; adminEmail: string; problems: string[] }[];
  added?: string[];
};

// Two buttons, one form: "check" shows the rows; "import" checks the same file again and imports
// the valid rows.
export async function importSchoolsAction(_prev: ImportSchoolsState, form: FormData): Promise<ImportSchoolsState> {
  const owner = await requireOwner();
  const result = await refusedOr(async () => {
    const file = await fileFrom(form, "file");
    if (!file) throw new InputError("Choose an XLSX or CSV file.");
    const rows = await checkSchoolFile(owner, await readTable(file.name, file.bytes));
    const imported = text(form, "intent") === "import" ? await importSchools(owner, rows) : null;
    return { file, rows, imported };
  });
  if (!result.ok) return { error: result.error };
  const { file, rows, imported } = result.value;
  const shown = rows.map(({ row, name, slug, adminEmail, problems }) => ({ row, name, slug, adminEmail, problems }));
  if (!imported) return { fileName: file.name, rows: shown };
  revalidatePath("/console/schools");
  const failed = imported.failed.map((f) => `${f.name}: ${f.problem}`).join(" ");
  return {
    fileName: file.name,
    added: imported.added,
    message: `Imported ${imported.added.length} school${imported.added.length === 1 ? "" : "s"}. Each Administrator has been sent an invitation.`,
    error: failed || undefined,
  };
}
