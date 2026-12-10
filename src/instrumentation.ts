// Next.js runs register() once when the server starts. Validating env here makes a
// missing variable stop the server immediately instead of failing on the first request.
// In development it also starts the minute-by-minute message tick (S10); in production a
// scheduler calls /jobs/tick instead.
import { getEnv } from "@/config/env";

export async function register() {
  const env = getEnv();
  if (process.env.NEXT_RUNTIME === "nodejs" && !env.IS_PRODUCTION && process.env.EDUPILOT_DEV_TICK !== "off") {
    const { startDevTicker } = await import("@/features/notices/dev-ticker");
    startDevTicker();
  }
}

// S17. Next.js calls this for every error a page, action or route throws on the server. The
// error is recorded and the owner emailed (src/features/operations/errors.ts). Only the path is
// kept, never the request body, so no pupil data ends up in the alert.
export async function onRequestError(error: unknown, request: { path: string; method: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { placeOf, recordErrorQuietly } = await import("@/features/operations/errors");
  const err = error as { message?: string; digest?: string };
  await recordErrorQuietly({ place: `${request.method} ${placeOf(request.path)}`, message: err?.message ?? String(error), digest: err?.digest });
}
