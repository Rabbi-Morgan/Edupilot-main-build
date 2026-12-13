// S26. Runs before every page: sends a request to the right address (console., practice., the
// school's own, or "Find your school" at the shared one). No database here: old addresses and
// unknown schools are handled in the root layout. Without ROOT_DOMAIN it changes nothing.
// The rules are in src/features/school-address/rules.ts.
import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/config/env";
import { originFor, routeRequest, siteForHost } from "@/features/school-address/rules";

export function proxy(request: NextRequest) {
  const { APP_URL, ROOT_DOMAIN } = getEnv();
  const path = request.nextUrl.pathname + request.nextUrl.search;
  const site = siteForHost(request.headers.get("host"), ROOT_DOMAIN);
  const target = routeRequest(site, path, {
    console: originFor({ kind: "console" }, APP_URL, ROOT_DOMAIN),
    practice: originFor({ kind: "practice" }, APP_URL, ROOT_DOMAIN),
    school: (slug) => originFor({ kind: "school", slug }, APP_URL, ROOT_DOMAIN),
  });
  if (target) return NextResponse.redirect(new URL(target, request.url), 307);

  // Pages cannot read their own URL; the root layout needs it to forward an old address.
  // Set here (never trusted from the browser: this overwrites whatever was sent).
  const forwarded = new Headers(request.headers);
  forwarded.set("x-edupilot-path", path);
  return NextResponse.next({ request: { headers: forwarded } });
}

export const config = {
  // Not for Next's own files, images, fonts or the favicon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp|css|js|woff2?)$).*)"],
};
