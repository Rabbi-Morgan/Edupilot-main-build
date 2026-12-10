// GET /health/check — for an uptime checker (S17, owner's choice: any free checker such as
// UptimeRobot, set up by the owner). 200 with {"ok": true} when the app can reach the database
// and, in production, the scheduler called /jobs/tick in the last TICK_STALE_MINUTES.
// 503 otherwise, so the checker alerts. No school data, no sign-in.
import { getEnv } from "@/config/env";
import { checkDatabase } from "@/db/health";
import { lastJobRun } from "@/features/operations/jobs";

export const dynamic = "force-dynamic";

// The tick runs every 5 minutes; three missed runs means the scheduler stopped.
const TICK_STALE_MINUTES = 15;

export async function GET() {
  const database = await checkDatabase();
  let tick: { ok: boolean; lastRun: string | null } = { ok: true, lastRun: null };
  if (database.ok) {
    try {
      const last = await lastJobRun("tick");
      const fresh = last !== null && Date.now() - last.getTime() < TICK_STALE_MINUTES * 60_000;
      // In development the app runs the tick itself and does not note it here.
      tick = { ok: fresh || !getEnv().IS_PRODUCTION, lastRun: last?.toISOString() ?? null };
    } catch {
      tick = { ok: false, lastRun: null };
    }
  }
  const ok = database.ok && tick.ok;
  return Response.json(
    { ok, database: database.ok ? { ok: true, latencyMs: database.latencyMs } : { ok: false }, tick },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
