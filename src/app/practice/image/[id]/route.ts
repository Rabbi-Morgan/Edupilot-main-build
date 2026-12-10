// GET /practice/image/[id] — a question's diagram, for signed-in Practice users only.
import { questionImage } from "@/features/practice/bank";
import { getPracticeUser } from "@/features/practice/session";

export async function GET(_request: Request, { params }: RouteContext<"/practice/image/[id]">) {
  const user = await getPracticeUser();
  if (!user) return new Response("Sign in first.", { status: 401 });
  const { id } = await params;
  const image = /^[0-9a-f-]{36}$/i.test(id) ? await questionImage(user, id) : null;
  if (!image) return new Response("Not found.", { status: 404 });
  return new Response(new Uint8Array(image.bytes), {
    headers: { "Content-Type": image.type, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
}
