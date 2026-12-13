// Who is signed in for this request. Use in server components and server actions.
//   const actor = await requireActor();                 // must be signed in
//   const actor = await requirePermission("users.view"); // must be signed in AND allowed
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db/client";
import type { Permission } from "@/features/permissions/catalogue";
import { can, loadActor, type Actor } from "@/features/permissions/actor";
import { hostSite } from "@/features/school-address/server";
import { SESSION_COOKIE } from "./cookies";
import { findSession } from "./sessions";

// cache(): several components on one page can ask without repeating the database work.
export const getActor = cache(async (): Promise<Actor | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await findSession(getDb(), token);
  if (!session) return null;
  // S26: a session counts only at its own school's address (never at the shared address, the
  // console's or Practice's). Cookies already stay on one address; this makes sure of it.
  const site = await hostSite();
  if (site.kind !== "single" && !(site.kind === "school" && site.slug === session.schoolSlug)) return null;
  return loadActor(session);
});

export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/sign-in");
  return actor;
}

// For pages: someone without the permission is sent to /no-access and sees no data.
// Server actions must still call assertCan() themselves; a page check alone is not enough.
export async function requirePermission(permission: Permission): Promise<Actor> {
  const actor = await requireActor();
  if (!can(actor, permission)) redirect("/no-access");
  return actor;
}

// For pages several groups use in different ways (e.g. results: teachers enter, approvers look).
// The service still checks exactly what each person may do.
export async function requireAnyPermission(...permissions: Permission[]): Promise<Actor> {
  const actor = await requireActor();
  if (!permissions.some((p) => can(actor, p))) redirect("/no-access");
  return actor;
}
