// When each scheduled job last finished (job_runs), so /health/check can tell whether the
// scheduler has stopped calling /jobs/tick. CENTRAL OPERATIONS DATA, owner connection.
import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { jobRuns } from "@/db/schema";

export async function noteJobFinished(job: string, detail: string, db: Db = getDb()): Promise<void> {
  const finishedAt = new Date();
  await db.insert(jobRuns).values({ job, finishedAt, detail }).onConflictDoUpdate({ target: jobRuns.job, set: { finishedAt, detail } });
}

export async function lastJobRun(job: string, db: Db = getDb()): Promise<Date | null> {
  const [row] = await db.select({ finishedAt: jobRuns.finishedAt }).from(jobRuns).where(eq(jobRuns.job, job));
  return row?.finishedAt ?? null;
}
