"use server";
// Server actions behind the sign-in forms and the Sessions page. Thin wrappers: the
// rules live in sign-in.ts and my-sessions.ts.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import {
  clearPendingEmail,
  clearSessionCookie,
  readPendingEmail,
  setPendingEmail,
  setSessionCookie,
} from "./cookies";
import { requireActor } from "./current-user";
import { clientIp } from "@/features/operations/client-ip";
import { hit, LIMITS } from "@/features/operations/rate-limit";
import { revokeMyOtherSessions, revokeMySession } from "./my-sessions";
import { isValidEmail, normaliseEmail, requestSignIn, signInWithCode, signInWithLink } from "./sign-in";

export type FormState = { error?: string };

async function withinSignInLimits(email: string): Promise<boolean> {
  const perAddress = await hit(LIMITS.signInEmailPerAddress, email);
  const perIp = await hit(LIMITS.signInEmailPerIp, await clientIp());
  return perAddress && perIp;
}

export async function requestSignInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const email = normaliseEmail(String(form.get("email") ?? ""));
  if (!isValidEmail(email)) return { error: "Enter your school email address." };

  // S17: limit sign-in emails per address and per network. Over the limit nothing is sent, but
  // the page is the same, so nobody can use it to test addresses.
  if (await withinSignInLimits(email)) await requestSignIn(getDb(), email);
  await setPendingEmail(email);
  // Same page whether or not the email is on record, so nobody can test addresses.
  redirect("/sign-in/check");
}

export async function resendCodeAction(): Promise<FormState> {
  const email = await readPendingEmail();
  if (!email) redirect("/sign-in");
  if (!(await withinSignInLimits(email))) return { error: "Too many sign-in emails. Please wait an hour and try again." };
  await requestSignIn(getDb(), email);
  return {};
}

export async function verifyCodeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const email = await readPendingEmail();
  if (!email) redirect("/sign-in");
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { error: "Enter the 6-digit code from the email." };

  const userAgent = (await headers()).get("user-agent");
  const result = await signInWithCode(getDb(), email, code, userAgent);
  if (!result.ok) {
    return {
      error:
        result.reason === "blocked"
          ? "Too many wrong codes. Ask for a new sign-in email."
          : "That code is wrong or has expired.",
    };
  }
  await setSessionCookie(result.sessionToken);
  await clearPendingEmail();
  redirect("/welcome");
}

// The Sign in button on the page the emailed link opens (/auth/link, S11). Only this press uses
// the link, so a mail scanner opening the link first does no harm.
export async function signInWithLinkAction(form: FormData): Promise<void> {
  const token = String(form.get("token") ?? "");
  const result = await signInWithLink(getDb(), token, (await headers()).get("user-agent"));
  if (!result.ok) redirect("/sign-in?expired=1");
  await setSessionCookie(result.sessionToken);
  await clearPendingEmail();
  redirect("/welcome");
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
