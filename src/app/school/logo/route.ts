// GET /school/logo — the signed-in person's school logo (stored in the database, see
// docs/DECISIONS.md). Other schools' logos cannot be fetched: the school comes from the
// session, never from the URL.
// SVG files can carry scripts. The Content-Security-Policy below stops them running if
// someone opens the logo URL directly; inside an <img> tag they never run anyway.
import { getActor } from "@/features/auth/current-user";
import { getLogo } from "@/features/setup/profile";

export async function GET() {
  const actor = await getActor();
  if (!actor) return new Response("Sign in first.", { status: 401 });
  const logo = await getLogo(actor);
  if (!logo) return new Response("No logo yet.", { status: 404 });

  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.type,
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      "X-Content-Type-Options": "nosniff",
      // The page adds ?v=<last change> to the URL, so a new logo is fetched straight away.
      "Cache-Control": "private, max-age=86400",
    },
  });
}
