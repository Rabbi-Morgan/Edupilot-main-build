"use server";
// Server actions for the Users pages. Each one finds the signed-in person and hands over
// to service.ts, which checks the permission (assertCan) — so a crafted request from a
// Parent is refused here exactly as the hidden button would be.
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/ActionForm/ActionForm";
import { requireActor } from "@/features/auth/current-user";
import { clientIp } from "@/features/operations/client-ip";
import { hit, LIMITS } from "@/features/operations/rate-limit";
import { ForbiddenError } from "@/features/permissions/actor";
import { addGuardianAccounts, INVITE_BATCH, inviteAllWaiting, inviteUser, sendInvitation, setUserDisabled, setUserGroups, UserInputError } from "./service";

export type UserFormState = { error?: string; done?: boolean };

// Turns the errors a person can fix (or should be told about) into a message.
// Anything else is a bug and should fail loudly.
function messageFor(error: unknown): string {
  if (error instanceof UserInputError || error instanceof ForbiddenError) return error.message;
  throw error;
}

// Invitations: per person invited and per network (brief: rate limit invitation resends).
async function withinInvitationLimits(userId: string): Promise<boolean> {
  const perUser = await hit(LIMITS.invitationPerUser, userId);
  const perIp = await hit(LIMITS.invitationPerIp, await clientIp());
  return perUser && perIp;
}
const TOO_MANY_INVITATIONS = "Too many invitations for this person. Please wait an hour and try again.";

export async function inviteUserAction(_prev: UserFormState, form: FormData): Promise<UserFormState> {
  const actor = await requireActor();
  try {
    await inviteUser(actor, {
      fullName: String(form.get("fullName") ?? ""),
      email: String(form.get("email") ?? ""),
      username: String(form.get("username") ?? ""),
      groupIds: form.getAll("groupIds").map(String),
      sendInvitation: form.get("sendInvitation") === "on",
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
// crafted request, so it is allowed to fail as an error page. Over the limit, nothing is sent.
export async function resendInviteAction(form: FormData): Promise<void> {
  const actor = await requireActor();
  const userId = String(form.get("userId") ?? "");
  if (await withinInvitationLimits(userId)) await sendInvitation(actor, userId);
  revalidatePath("/access/users");
}

// "Send invitation" on a person's page.
export async function sendInvitationAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const userId = String(form.get("userId") ?? "");
  if (!(await withinInvitationLimits(userId))) return { error: TOO_MANY_INVITATIONS };
  try {
    await sendInvitation(actor, userId);
  } catch (error) {
    return { error: messageFor(error) };
  }
  revalidatePath("/access", "layout");
  return { message: "Invitation sent. The link works once, for 30 days." };
}

export async function inviteAllWaitingAction(): Promise<FormState> {
  const actor = await requireActor();
  try {
    const { queued } = await inviteAllWaiting(actor);
    revalidatePath("/access", "layout");
    return {
      message: queued
        ? `${queued} invitation${queued === 1 ? " is" : "s are"} on the way. They go out ${INVITE_BATCH} every 5 minutes.`
        : "Nobody is waiting for an invitation.",
    };
  } catch (error) {
    return { error: messageFor(error) };
  }
}

export async function addGuardianAccountsAction(): Promise<FormState> {
  const actor = await requireActor();
  try {
    const { created, joined } = await addGuardianAccounts(actor);
    revalidatePath("/access", "layout");
    return { message: `Made ${created} parent account${created === 1 ? "" : "s"}; added ${joined} staff to Parent. Send their invitations next.` };
  } catch (error) {
    return { error: messageFor(error) };
  }
}

export async function enableUserAction(form: FormData): Promise<void> {
  const actor = await requireActor();
  await setUserDisabled(actor, String(form.get("userId") ?? ""), false);
  revalidatePath("/access", "layout");
}
