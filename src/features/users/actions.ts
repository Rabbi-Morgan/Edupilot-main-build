"use server";
// Server actions for the Users pages. Each one finds the signed-in person and hands over
// to service.ts, which checks the permission (assertCan) — so a crafted request from a
// Parent is refused here exactly as the hidden button would be.
import { revalidatePath } from "next/cache";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { inviteUser, resendInvite, setUserDisabled, setUserGroups, UserInputError } from "./service";

export type UserFormState = { error?: string; done?: boolean };

// Turns the errors a person can fix (or should be told about) into a message.
// Anything else is a bug and should fail loudly.
function messageFor(error: unknown): string {
  if (error instanceof UserInputError || error instanceof ForbiddenError) return error.message;
  throw error;
}

export async function inviteUserAction(_prev: UserFormState, form: FormData): Promise<UserFormState> {
  const actor = await requireActor();
  try {
    await inviteUser(actor, {
      fullName: String(form.get("fullName") ?? ""),
      email: String(form.get("email") ?? ""),
      groupIds: form.getAll("groupIds").map(String),
    });
  } catch (error) {
    return { error: messageFor(error) };
  }
  revalidatePath("/access", "layout");
  return { done: true };
}

export async function saveUserGroupsAction(
  _prev: UserFormState,
  form: FormData,
): Promise<UserFormState> {
  const actor = await requireActor();
  try {
    await setUserGroups(actor, String(form.get("userId") ?? ""), form.getAll("groupIds").map(String));
  } catch (error) {
    return { error: messageFor(error) };
  }
  revalidatePath("/access", "layout");
  return { done: true };
}

export async function setUserDisabledAction(
  _prev: UserFormState,
  form: FormData,
): Promise<UserFormState> {
  const actor = await requireActor();
  try {
    await setUserDisabled(actor, String(form.get("userId") ?? ""), form.get("disabled") === "true");
  } catch (error) {
    return { error: messageFor(error) };
  }
  revalidatePath("/access", "layout");
  return { done: true };
}

// Row buttons on the Users table (Resend, Enable). A refusal here can only come from a
// crafted request, so it is allowed to fail as an error page.
export async function resendInviteAction(form: FormData): Promise<void> {
  const actor = await requireActor();
  await resendInvite(actor, String(form.get("userId") ?? ""));
  revalidatePath("/access/users");
}

export async function enableUserAction(form: FormData): Promise<void> {
  const actor = await requireActor();
  await setUserDisabled(actor, String(form.get("userId") ?? ""), false);
  revalidatePath("/access", "layout");
}
