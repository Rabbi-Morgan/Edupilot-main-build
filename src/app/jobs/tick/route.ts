// POST or GET /jobs/tick — runs the message tick for every school (src/features/notices/tick.ts),
// and (S16) submits Edupilot Practice mock exams whose time ran out with the page closed, and
// (S24) the platform jobs: renewal and hosting reminders, the missing-backup alert.
// Call it every 5 minutes from a scheduler (Vercel Cron, a server crontab) with the header
// "Authorization: Bearer <CRON_SECRET>". Without CRON_SECRET set, it refuses every call.
import { getEnv } from "@/config/env";
import { runTick } from "@/features/notices/tick";
import { recordErrorQuietly } from "@/features/operations/errors";
import { noteJobFinished } from "@/features/operations/jobs";
import { runPlatformTick } from "@/features/platform/tick";
import { finishExpiredAttempts } from "@/features/practice/attempts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = getEnv().CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Not allowed." }, { status: 401 });
  try {
    const tick = await runTick();
    const result = { ...tick, mocksSubmitted: await finishExpiredAttempts(), platform: await runPlatformTick() };
    // S17: /health/check reports a scheduler that stopped calling this.
    await noteJobFinished("tick", JSON.stringify(result));
    return Response.json(result);
  } catch (error) {
    await recordErrorQuietly({ place: "job /jobs/tick", message: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

export const GET = POST;
