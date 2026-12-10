// S17 operations data: rate limits and recorded server errors.
//
// CENTRAL DATA, NOT TENANT DATA: these rows protect and watch the whole service, not one
// school, so they have no school_id. Row-level security is on with no policy and no grant, so
// the school app's restricted role (withSchool) cannot read them. Only
// src/features/operations/ uses them, through the owner connection, marked "CENTRAL OPERATIONS DATA".
import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// One counter per action and caller (for example "sign-in-email:<hash of the address>").
// The key is a sha256 hash, so no email address or IP address is stored here.
export const rateLimitHits = pgTable("rate_limit_hits", {
  key: text("key").primaryKey(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
  hits: integer("hits").notNull(),
});

// A server error, recorded by instrumentation.ts (onRequestError) and the jobs. The owner is
// emailed about the first of each kind in a quiet spell (src/features/operations/errors.ts).
export const appErrors = pgTable(
  "app_errors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    happenedAt: timestamp("happened_at", { withTimezone: true }).notNull().defaultNow(),
    // Same error, same place: used to send one email, not hundreds.
    fingerprint: text("fingerprint").notNull(),
    // Where: the request path without its query string, or the job's name.
    place: text("place").notNull(),
    message: text("message").notNull(),
    // Next.js's error digest: matches the code shown to the person and the server log.
    digest: text("digest"),
    alerted: integer("alerted").notNull().default(0),
  },
  (table) => [index("app_errors_fingerprint_idx").on(table.fingerprint, table.happenedAt)],
);

// The last time each scheduled job finished, so /health/check can tell a stopped scheduler.
export const jobRuns = pgTable("job_runs", {
  job: text("job").primaryKey(),
  finishedAt: timestamp("finished_at", { withTimezone: true }).notNull(),
  detail: text("detail"),
});
