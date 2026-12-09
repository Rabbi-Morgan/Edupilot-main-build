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
