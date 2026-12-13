// S26 per-school web addresses: which site this request is for, and the addresses for links.
//
// CROSS-SCHOOL ACCESS: a request to wakefield.edu-pilot.net arrives before we know the school,
// so findSchoolHost() looks the school up by its address on the owner connection (schools and
// platform_old_addresses only: id, name, slug). Everything after that uses withSchool().
import { and, eq, gt } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getEnv } from "@/config/env";
import { getDb, type Db } from "@/db/client";
import { platformOldAddresses, schoolProfiles, schools } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { movedPath, originFor, siteForHost, type Site } from "./rules";

// The site from the Host header alone (no database).
export async function hostSite(): Promise<Site> {
  return siteForHost((await headers()).get("host"), getEnv().ROOT_DOMAIN);
}

// The path and query of this request, as the proxy passed it on (pages cannot read the URL).
export async function requestPath(): Promise<string> {
  return (await headers()).get("x-edupilot-path") || "/";
}

export type SchoolHost =
  | { kind: "school"; school: { id: string; name: string; slug: string } }
  | { kind: "moved"; to: string }
  | { kind: "unknown" };

export async function findSchoolHost(slug: string, db: Db = getDb(), now = new Date()): Promise<SchoolHost> {
  const [school] = await db.select({ id: schools.id, name: schools.name, slug: schools.slug }).from(schools).where(eq(schools.slug, slug));
  if (school) return { kind: "school", school };
  const [old] = await db
    .select({ to: schools.slug })
    .from(platformOldAddresses)
    .innerJoin(schools, eq(schools.id, platformOldAddresses.schoolId))
    .where(and(eq(platformOldAddresses.slug, slug), gt(platformOldAddresses.forwardsUntil, now)));
  return old ? { kind: "moved", to: old.to } : { kind: "unknown" };
}

// The school this request's address names, once per request. Null on any other site.
export const currentSchoolHost = cache(async (): Promise<SchoolHost | null> => {
  const site = await hostSite();
  return site.kind === "school" ? findSchoolHost(site.slug) : null;
});

// The school whose address this is, or null (single site, shared address, console, Practice).
export async function hostSchool(): Promise<{ id: string; name: string; slug: string } | null> {
  const host = await currentSchoolHost();
  return host?.kind === "school" ? host.school : null;
}

// The school's name and colour for the pages before sign-in at its own address.
export const hostSchoolLook = cache(async (): Promise<{ name: string; theme: string } | null> => {
  const school = await hostSchool();
  if (!school) return null;
  const [profile] = await withSchool(school.id, (tx) => tx.select({ theme: schoolProfiles.theme }).from(schoolProfiles));
  return { name: school.name, theme: profile?.theme ?? "indigo" };
});

// ---------------------------------------------------------------- addresses for links and emails

export function schoolOrigin(slug: string): string {
  const env = getEnv();
  return originFor({ kind: "school", slug }, env.APP_URL, env.ROOT_DOMAIN);
}

export function consoleOrigin(): string {
  const env = getEnv();
  return originFor({ kind: "console" }, env.APP_URL, env.ROOT_DOMAIN);
}

export function practiceOrigin(): string {
  const env = getEnv();
  return originFor({ kind: "practice" }, env.APP_URL, env.ROOT_DOMAIN);
}

// How the Owner sees a school's address: "wakefield.edu-pilot.net" (or the slug with one site).
export function schoolAddressLabel(slug: string): string {
  const root = getEnv().ROOT_DOMAIN;
  return root ? `${slug}.${root}` : slug;
}

// For pages reached by a link that belongs to one school (invitation, reset, result link):
// when this request is not at that school's address, go there with the same path.
export async function sendToSchoolAddress(slug: string, path: string): Promise<void> {
  const site = await hostSite();
  if (site.kind === "single" || (site.kind === "school" && site.slug === slug)) return;
  redirect(schoolOrigin(slug) + path);
}

// The root layout: an old address forwards to the new one, same path.
export async function forwardIfMoved(): Promise<"ok" | "unknown"> {
  const host = await currentSchoolHost();
  if (!host || host.kind === "school") return "ok";
  if (host.kind === "unknown") return "unknown";
  const site = await hostSite();
  const from = site.kind === "school" ? site.slug : "";
  redirect(schoolOrigin(host.to) + movedPath(await requestPath(), from, host.to));
}
