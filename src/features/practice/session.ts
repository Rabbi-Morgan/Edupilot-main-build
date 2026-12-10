// Who is signed in to Practice on this device. Practice has its own cookie, separate from
// the school app's: signing out of one never signs you out of the other.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getEnv } from "@/config/env";
import { findPracticeUser, PRACTICE_SESSION_DAYS, type PracticeUser } from "./accounts";

export const PRACTICE_COOKIE = "edupilot_practice";

export async function setPracticeCookie(token: string) {
  (await cookies()).set(PRACTICE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: getEnv().IS_PRODUCTION,
    path: "/practice",
    maxAge: PRACTICE_SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function readPracticeCookie(): Promise<string | undefined> {
  return (await cookies()).get(PRACTICE_COOKIE)?.value;
}

export async function clearPracticeCookie() {
  (await cookies()).delete({ name: PRACTICE_COOKIE, path: "/practice" });
}

export const getPracticeUser = cache(async (): Promise<PracticeUser | null> => findPracticeUser(await readPracticeCookie()));

export async function requirePracticeUser(): Promise<PracticeUser> {
  const user = await getPracticeUser();
  if (!user) redirect("/practice/sign-in");
  return user;
}

// The practice team pages (question bank, import, formats, school link).
export async function requireEditor(): Promise<PracticeUser> {
  const user = await requirePracticeUser();
  if (user.role !== "editor") redirect("/practice");
  return user;
}
