// Development only: runs the message tick every minute inside `npm run dev`, so absence messages,
// reminders and retries happen without a scheduler. Started from src/instrumentation.ts.
// Turn it off with EDUPILOT_DEV_TICK=off in .env.local. Also runs the platform jobs (S24
// reminders, S25 exports), as /jobs/tick does in production.
import { runPlatformTick } from "@/features/platform/tick";
import { runTick } from "./tick";

const state = globalThis as unknown as { edupilotTicker?: { timer: ReturnType<typeof setInterval>; running: boolean } };

export function startDevTicker() {
  if (state.edupilotTicker) return; // dev reloads run register() again
  const ticker = {
    running: false,
    timer: setInterval(async () => {
      if (ticker.running) return; // the last run is still going (slow dev database)
      ticker.running = true;
      try {
        const result = await runTick();
        if (result.queued || result.sent || result.failed || result.errors) console.log("Message tick:", result);
        const platform = await runPlatformTick();
        if (platform.exportMade || platform.renewalReminders || platform.hostingReminders) console.log("Platform tick:", platform);
      } catch (error) {
        console.error("Dev message tick failed:", error);
      } finally {
        ticker.running = false;
      }
    }, 60_000),
  };
  state.edupilotTicker = ticker;
  console.log("Message tick: runs every minute in development (EDUPILOT_DEV_TICK=off to stop).");
}
