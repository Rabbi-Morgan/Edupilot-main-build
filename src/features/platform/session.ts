// Who is signed in to the Platform Console on this device. The console has its own cookie,
// sent only to /console pages: the school app never reads it, and the console never reads the
// school app's cookie, so a school account cannot reach the console whatever its permissions.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getEnv } from "@/config/env";
import { findOwner, findPendingOwner, OWNER_SESSION_HOURS, type Owner, type PendingOwner } from "./accounts";

export const CONSOLE_COOKIE = "edupilot_console";

export async function setConsoleCookie(token: string) {
  (await cookies()).set(CONSOLE_COOKIE, token, {
    httpOnly: true,
    // Strict: the console is never opened from a link on another site with the cookie attached.
    sameSite: "strict",
    secure: getEnv().IS_PRODUCTION,
    path: "/console",
    maxAge: OWNER_SESSION_HOURS * 60 * 60,
  });
}

export async function readConsoleCookie(): Promise<string | undefined> {
  return (await cookies()).get(CONSOLE_COOKIE)?.value;
}

export async function clearConsoleCookie() {
  (await cookies()).delete({ name: CONSOLE_COOKIE, path: "/console" });
}

export const getOwner = cache(async (): Promise<Owner | null> => findOwner(await readConsoleCookie()));

// Every console page and action starts with this (checked on the server). It lets in owners and
// Support; services that change anything also call assertOwnerRole (accounts.ts).
export async function requireOwner(): Promise<Owner> {
  const owner = await getOwner();
  if (!owner) redirect("/console/sign-in");
  return owner;
}

// Only the two-step page: the password is done, the authenticator code is not.
export async function requirePendingOwner(): Promise<PendingOwner> {
  if (await getOwner()) redirect("/console/schools");
  const pending = await findPendingOwner(await readConsoleCookie());
  if (!pending) redirect("/console/sign-in");
  return pending;
}
