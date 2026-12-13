// POST /jobs/backup-report — the backup workflow reports each run (S24, Figma P04 "Last backup").
// Body: {"kind": "hourly" | "nightly" | "drill", "ok": true | false, "detail": "..."}. Same
// "Authorization: Bearer <CRON_SECRET>" as /jobs/tick. A failed run emails the alert recipients.
import { getEnv } from "@/config/env";
import { recordBackupRun } from "@/features/platform/backups";
import { InputError } from "@/lib/input-error";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = getEnv().CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Not allowed." }, { status: 401 });
  let body: { kind?: unknown; ok?: unknown; detail?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  try {
    const run = await recordBackupRun({ kind: String(body.kind ?? ""), ok: body.ok === true || body.ok === "true", detail: typeof body.detail === "string" ? body.detail : "" });
    return Response.json({ id: run.id, ok: run.ok });
  } catch (error) {
    if (error instanceof InputError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
