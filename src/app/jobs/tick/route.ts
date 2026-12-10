// POST or GET /jobs/tick — runs the message tick for every school (src/features/notices/tick.ts),
// and (S16) submits Edupilot Practice mock exams whose time ran out with the page closed.
// Call it every 5 minutes from a scheduler (Vercel Cron, a server crontab) with the header
// "Authorization: Bearer <CRON_SECRET>". Without CRON_SECRET set, it refuses every call.
import { getEnv } from "@/config/env";
import { runTick } from "@/features/notices/tick";
import { finishExpiredAttempts } from "@/features/practice/attempts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = getEnv().CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Not allowed." }, { status: 401 });
  const tick = await runTick();
  return Response.json({ ...tick, mocksSubmitted: await finishExpiredAttempts() });
}

export const GET = POST;
