// The two cookies sign-in uses. Both are httpOnly (page scripts cannot read them).
import { cookies } from "next/headers";
import { getEnv } from "@/config/env";
import { SESSION_DAYS } from "./sessions";
import { LINK_MINUTES } from "./sign-in";

export const SESSION_COOKIE = "edupilot_session";
// Remembers which email asked for a code, so the code page does not need it in the URL.
export const PENDING_EMAIL_COOKIE = "edupilot_signin_email";

function baseOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: getEnv().IS_PRODUCTION,
    path: "/",
  };
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    ...baseOptions(),
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function setPendingEmail(email: string) {
  (await cookies()).set(PENDING_EMAIL_COOKIE, email, {
    ...baseOptions(),
    maxAge: LINK_MINUTES * 60,
  });
}

export async function readPendingEmail(): Promise<string | undefined> {
  return (await cookies()).get(PENDING_EMAIL_COOKIE)?.value;
}

export async function clearPendingEmail() {
  (await cookies()).delete(PENDING_EMAIL_COOKIE);
}
