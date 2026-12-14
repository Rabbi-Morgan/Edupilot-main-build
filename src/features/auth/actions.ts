"use server";
// Server actions behind the sign-in, invitation, password and Sessions pages. Thin wrappers:
// the rules live in sign-in.ts, account-links.ts, my-password.ts and my-sessions.ts.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getDb } from "@/db/client";
import { clientIp } from "@/features/operations/client-ip";
import { recordErrorQuietly } from "@/features/operations/errors";
import { hit, LIMITS } from "@/features/operations/rate-limit";
import { hostSchool, hostSite } from "@/features/school-address/server";
import { InputError } from "@/lib/input-error";
import { requestPasswordReset, spendPasswordLink, type LinkKind } from "./account-links";
import { clearSessionCookie, setSessionCookie } from "./cookies";
import { handoverUrl, parkSession } from "./handover";
import { requireActor } from "./current-user";
import { normaliseEmail } from "./identifiers";
import { changeMyPassword } from "./my-password";
import { revokeMyOtherSessions, revokeMySession } from "./my-sessions";
import { signInWithPassword } from "./sign-in";

export type FormState = { error?: string; message?: string; schools?: { id: string; name: string }[] };

// The one message for every failed sign-in, so it never says which part was wrong or whether
// the account exists (brief).
const SIGN_IN_FAILED = "That sign-in did not work. Check your details and try again. After many tries, wait 15 minutes.";

export async function signInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const identifier = normaliseEmail(String(form.get("identifier") ?? ""));
  const password = String(form.get("password") ?? "");
  // S26: at a school's own address only that school's people can sign in.
  const site = await hostSite();
  const here = site.kind === "school" ? await hostSchool() : null;
  if (site.kind === "school" && !here) return { error: SIGN_IN_FAILED };
  const schoolId = here?.id ?? (String(form.get("schoolId") ?? "") || undefined);
  if (!identifier || !password) return { error: "Enter your username, email or School ID, and your password." };

  const perIdentifier = await hit(LIMITS.signInPerIdentifier, identifier);
  const perIp = await hit(LIMITS.signInPerIp, await clientIp());
  if (!perIdentifier || !perIp) return { error: SIGN_IN_FAILED };

  const result = await signInWithPassword(getDb(), { identifier, password, schoolId }, (await headers()).get("user-agent"));
  if (!result.ok) return result.reason === "choose" ? { schools: result.schools } : { error: SIGN_IN_FAILED };
  await signInHere(result.sessionToken, String(form.get("next") ?? ""));
  return {};
}

// Signed in: the cookie for this address, or, at the shared address, on to the school's own.
async function signInHere(sessionToken: string, next: string) {
  if ((await hostSite()).kind === "app") {
    const parked = await parkSession(getDb(), sessionToken);
    if (parked) redirect(handoverUrl(parked, next || "/welcome"));
  }
  await setSessionCookie(sessionToken);
  redirect("/welcome");
}

// The button on the invitation page and on the reset page. Opening those pages (a GET) never
// uses the link; only this does.
async function finishWithLink(kind: LinkKind, form: FormData): Promise<FormState> {
  let result;
  try {
    result = await spendPasswordLink(
      getDb(),
      {
        token: String(form.get("token") ?? ""),
        kind,
        password: String(form.get("password") ?? ""),
        confirm: String(form.get("confirm") ?? ""),
      },
      (await headers()).get("user-agent"),
    );
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
  if (!result.ok) {
    return {
      error:
        kind === "invitation"
          ? "This invitation has expired or was already used. Ask the school's Administrator to send a new one."
          : "This reset link has expired or was already used. Ask for a new one on the Forgot password page.",
    };
  }
  await signInHere(result.sessionToken, "");
  return {};
}

export async function acceptInvitationAction(_prev: FormState, form: FormData): Promise<FormState> {
  return finishWithLink("invitation", form);
}

export async function resetPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  return finishWithLink("reset", form);
}

export async function forgotPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const identifier = normaliseEmail(String(form.get("identifier") ?? ""));
  if (!identifier) return { error: "Enter your username, email or School ID." };
  const perIdentifier = await hit(LIMITS.resetPerIdentifier, identifier);
  const perIp = await hit(LIMITS.resetPerIp, await clientIp());
  // The emails are sent after the response, so the answer takes the same time and says the
  // same thing whether or not the account exists (and whether or not a limit was reached).
  if (perIdentifier && perIp) {
    after(() => requestPasswordReset(getDb(), identifier).catch((error) => recordErrorQuietly({ place: "forgot password", message: error instanceof Error ? error.message : String(error) })));
  }
  return { message: "If an account matches, we have emailed a link to reset the password. It works for 1 hour." };
}

export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  if (!(await hit(LIMITS.passwordChangePerUser, actor.userId))) return { error: "Too many tries. Please wait 15 minutes and try again." };
  try {
    const { otherSessionsEnded } = await changeMyPassword(actor, {
      current: String(form.get("current") ?? ""),
      next: String(form.get("password") ?? ""),
      confirm: String(form.get("confirm") ?? ""),
    });
    revalidatePath("/account", "layout");
    return { message: otherSessionsEnded ? `Password changed. ${otherSessionsEnded} other device${otherSessionsEnded === 1 ? " was" : "s were"} signed out.` : "Password changed." };
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
}

export async function signOutAction(): Promise<void> {
  const actor = await requireActor();
  await revokeMySession(actor, actor.sessionId);
  await clearSessionCookie();
  redirect("/sign-in");
}

export async function revokeSessionAction(form: FormData): Promise<void> {
  const actor = await requireActor();
  await revokeMySession(actor, String(form.get("sessionId") ?? ""));
  revalidatePath("/account/sessions");
}

export async function revokeOtherSessionsAction(): Promise<void> {
  const actor = await requireActor();
  await revokeMyOtherSessions(actor);
  revalidatePath("/account/sessions");
}
