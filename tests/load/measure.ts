// Shared by the load tests: percentiles, timing, "N at once", and the results table that the
// "Load test" workflow shows on the run page (load-results.txt) and in the job summary.
import { appendFileSync } from "node:fs";

export const pct = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0;
};

export async function timed<T>(work: () => Promise<T>): Promise<{ ms: number; value: T }> {
  const t = performance.now();
  const value = await work();
  return { ms: performance.now() - t, value };
}

// Runs tasks with at most `limit` at once, like many phones at the same moment.
export async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out: T[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < tasks.length) {
        const i = next++;
        out[i] = await tasks[i]();
      }
    }),
  );
  return out;
}

export function loadReport(title: string) {
  const lines: string[] = [`## ${title}`, "", "| Target | Measured | Limit | Result |", "|---|---|---|---|"];
  return {
    record(target: string, measured: string, limit: string, ok: boolean) {
      lines.push(`| ${target} | ${measured} | ${limit} | ${ok ? "pass" : "FAIL"} |`);
      // One line per result in load-results.txt; the workflow turns each into a notice on the run
      // page (readable without signing in to GitHub) and the job summary.
      appendFileSync("load-results.txt", `${target}: ${measured} (limit ${limit}) ${ok ? "pass" : "FAIL"}\n`);
    },
    print() {
      const text = lines.join("\n");
      console.log(`\n${text}\n`);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
    },
  };
}

// `npm run test:load` sets npm_lifecycle_event, so it works the same on Windows and Linux.
export const loadTestWanted = Boolean(process.env.LOAD_TEST) || process.env.npm_lifecycle_event === "test:load";
