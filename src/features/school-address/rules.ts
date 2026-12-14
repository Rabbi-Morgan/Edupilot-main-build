// S26 per-school web addresses: the rules, as plain functions (no database, no request).
//
// With ROOT_DOMAIN set (production: "edu-pilot.net") the address decides the site:
//   <slug>.edu-pilot.net   a school: its own sign-in, its people only
//   app.edu-pilot.net      the shared address: "Find your school", old links, then on to the school
//   console.edu-pilot.net  the Platform Console
//   practice.edu-pilot.net Edupilot Practice
// Any other host (the bare domain, www, an old hosting address) is treated as the shared one.
// Without ROOT_DOMAIN (development, tests) there is one site and everything works as before S26.
// Paths do not change: the console is still /console/..., Practice /practice/... on its own host.

export type Site =
  | { kind: "single" }
  | { kind: "app" }
  | { kind: "console" }
  | { kind: "practice" }
  | { kind: "school"; slug: string };

// An old address keeps forwarding this long after the Owner changes it (owner's choice).
export const OLD_ADDRESS_DAYS = 90;

// Names a school can never take: Edupilot's own sites and common service names.
export const RESERVED = new Set(["www", "app", "api", "console", "admin", "platform", "practice", "edupilot", "mail", "status"]);

// A school's address: 3 to 40 lower-case letters, numbers or hyphens. Also /apply/<slug>.
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

// The request's host header ("wakefield.edu-pilot.net:443") → which site it is.
export function siteForHost(host: string | null | undefined, rootDomain: string | undefined): Site {
  if (!rootDomain) return { kind: "single" };
  const name = (host ?? "").toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  const root = rootDomain.toLowerCase();
  if (!name.endsWith(`.${root}`)) return { kind: "app" };
  const sub = name.slice(0, -(root.length + 1));
  if (sub === "console") return { kind: "console" };
  if (sub === "practice") return { kind: "practice" };
  if (sub.includes(".") || RESERVED.has(sub) || !SLUG.test(sub)) return { kind: "app" };
  return { kind: "school", slug: sub };
}

// The address of a site, built from APP_URL so the scheme and port match (http://…:3000 in
// development, https:// in production). Without ROOT_DOMAIN every site is APP_URL.
export function originFor(site: Exclude<Site, { kind: "single" }>, appUrl: string, rootDomain: string | undefined): string {
  if (!rootDomain) return appUrl;
  const url = new URL(appUrl);
  if (site.kind === "app") return url.origin;
  url.hostname = `${site.kind === "school" ? site.slug : site.kind}.${rootDomain}`;
  return url.origin;
}

// A "next" path from a query string: only a path on the same site ("/fees", not "//evil.com").
export function safeNext(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}

const startsWith = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);

// Paths every site serves: health checks, the scheduler's jobs, development pages.
const EVERYWHERE = ["/health", "/jobs", "/dev"];

// Paths the shared address still serves. Everything else asks "Find your school" first.
const SHARED = ["/find-school", "/sign-in", "/forgot-password", "/invite", "/reset-password", "/r", ...EVERYWHERE];

// Where the proxy sends a request before any page runs; null = serve it here.
// `path` includes the query string. Old school addresses are checked later, in the root
// layout, because that needs the database.
export function routeRequest(
  site: Site,
  path: string,
  origins: { console: string; practice: string; school: (slug: string) => string },
): string | null {
  if (site.kind === "single") return null;
  if (EVERYWHERE.some((p) => startsWith(path, p))) return null;
  if (startsWith(path, "/console")) return site.kind === "console" ? null : origins.console + path;
  if (startsWith(path, "/practice")) return site.kind === "practice" ? null : origins.practice + path;
  if (site.kind === "console") return "/console";
  if (site.kind === "practice") return "/practice";

  // /apply/<slug> belongs on that school's own address.
  const apply = /^\/apply\/([a-z0-9-]+)/.exec(path);
  if (apply && !(site.kind === "school" && site.slug === apply[1]) && SLUG.test(apply[1])) return origins.school(apply[1]) + path;

  if (site.kind === "school") return startsWith(path, "/find-school") ? "/sign-in" : null;
  // The shared address.
  if (apply || SHARED.some((p) => startsWith(path, p))) return null;
  return path === "/" ? "/find-school" : `/find-school?next=${encodeURIComponent(path)}`;
}

// After the Owner changes an address: the same path on the new one. /apply/<old> becomes
// /apply/<new> so printed application links keep working.
export function movedPath(path: string, oldSlug: string, newSlug: string): string {
  return path.replace(new RegExp(`^/apply/${oldSlug}(?=/|\\?|$)`), `/apply/${newSlug}`);
}
