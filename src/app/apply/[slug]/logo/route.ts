// GET /apply/<slug>/logo — the school's logo on its public application page. Same safety
// headers as /school/logo: an SVG cannot run scripts if opened directly.
import { publicLogo } from "@/features/admissions/public";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const logo = await publicLogo((await params).slug);
  if (!logo) return new Response("No logo.", { status: 404 });
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.type,
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
