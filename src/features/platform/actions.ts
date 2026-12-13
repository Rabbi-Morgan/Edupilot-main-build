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
import { addSchool, setSchoolStatus } from "./schools";
import { clearConsoleCookie, readConsoleCookie, requireOwner, setConsoleCookie } from "./session";

export type ConsoleFormState = { error?: string; message?: string };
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
  redirect("/console/schools");
}

export async function consoleSetPasswordAction(_prev: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const result = await refusedOr(async () => {
    await assertWithinLimit(LIMITS.consoleSignInPerIp, await clientIp());
    return setOwnerPassword(text(form, "token"), text(form, "password"), text(form, "confirm"));
  });
  if (!result.ok) return { error: result.error };
  await setConsoleCookie(result.value);
  redirect("/console/schools");
}

export async function consoleSignOutAction(): Promise<void> {
  await endOwnerSession(await readConsoleCookie());
  await clearConsoleCookie();
  redirect("/console/sign-in");
}

export async function addSchoolAction(_prev: AddSchoolState, form: FormData): Promise<AddSchoolState> {
  const owner = await requireOwner();
  const input = { name: text(form, "name"), slug: text(form, "slug"), adminName: text(form, "adminName"), adminEmail: text(form, "adminEmail") };
  const result = await refusedOr(() => addSchool(owner, input));
  if (!result.ok) return { error: result.error };
  revalidatePath("/console/schools");
  const { schoolId, username, inviteToken } = result.value;
  return {
    message: "School added. The invitation email is on its way.",
    added: { schoolId, name: input.name.trim(), adminEmail: input.adminEmail.trim().toLowerCase(), username, link: linkUrl("invitation", inviteToken) },
  };
}

export async function setSchoolStatusAction(_prev: ConsoleFormState, form: FormData): Promise<ConsoleFormState> {
  const owner = await requireOwner();
  const schoolId = text(form, "schoolId");
  const status = text(form, "status");
  if (status !== "active" && status !== "suspended") return { error: "Choose a status." };
  const result = await refusedOr(() => setSchoolStatus(owner, schoolId, status));
  if (!result.ok) return { error: result.error };
  revalidatePath("/console/schools");
  revalidatePath(`/console/schools/${schoolId}`);
  return { message: status === "suspended" ? "School suspended. Nobody there can sign in." : "The school can sign in again." };
}
