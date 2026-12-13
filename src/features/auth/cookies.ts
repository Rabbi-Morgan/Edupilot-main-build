// The sign-in cookie. httpOnly: page scripts cannot read it.
import { cookies } from "next/headers";
import { getEnv } from "@/config/env";
import { SESSION_DAYS } from "./sessions";

export const SESSION_COOKIE = "edupilot_session";

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: getEnv().IS_PRODUCTION,
    path: "/",
  };
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    ...sessionCookieOptions(),
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}
