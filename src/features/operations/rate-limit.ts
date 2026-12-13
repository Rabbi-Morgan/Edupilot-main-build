// Rate limits for pages anyone can reach (S17 security review): password sign-in, forgot
// password, invitations, Practice
// sign-in, sign-up, password reset and code redemption, result-link digits.
//
// CENTRAL OPERATIONS DATA: one counter row per action and caller in rate_limit_hits, read on
// the owner connection. A fixed window: the first hit starts it, later hits count up, and after
// `windowSeconds` the count starts again. Keys are hashed, so no email or IP address is stored.
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { InputError } from "@/lib/input-error";

export type Limit = { action: string; max: number; windowSeconds: number };

// The limits in one place, so they are easy to read and change.
export const LIMITS = {
  // Password sign-in (staff and parents). The account itself locks after 10 wrong passwords.
  signInPerIdentifier: { action: "sign-in-id", max: 20, windowSeconds: 900 },
  signInPerIp: { action: "sign-in-ip", max: 100, windowSeconds: 900 },
  // S26 "Find your school" searches per network.
  findSchoolPerIp: { action: "find-school-ip", max: 60, windowSeconds: 900 },
  // Forgot password: reset emails per identifier and per network.
  resetPerIdentifier: { action: "reset-id", max: 3, windowSeconds: 3600 },
  resetPerIp: { action: "reset-ip", max: 20, windowSeconds: 3600 },
  // Invitations an Administrator sends: per person invited, and per network.
  invitationPerUser: { action: "invitation-user", max: 5, windowSeconds: 3600 },
  invitationPerIp: { action: "invitation-ip", max: 600, windowSeconds: 3600 },
  // Guesses of the current password on Account → Password.
  passwordChangePerUser: { action: "password-change", max: 10, windowSeconds: 900 },
  practiceSignInPerIp: { action: "practice-sign-in-ip", max: 30, windowSeconds: 900 },
  practiceSignUpPerIp: { action: "practice-sign-up-ip", max: 10, windowSeconds: 3600 },
  practiceResetPerIp: { action: "practice-reset-ip", max: 10, windowSeconds: 3600 },
  // Platform Console sign-in (the owner account also locks after 5 wrong passwords).
  consoleSignInPerIp: { action: "console-sign-in-ip", max: 20, windowSeconds: 900 },
  redeemPerAccount: { action: "practice-redeem", max: 10, windowSeconds: 3600 },
  resultLinkDigitsPerIp: { action: "result-link-digits-ip", max: 30, windowSeconds: 3600 },
} satisfies Record<string, Limit>;

function keyFor(limit: Limit, subject: string) {
  return `${limit.action}:${createHash("sha256").update(subject.toLowerCase()).digest("hex")}`;
}

// Counts one hit and says whether it is still within the limit.
export async function hit(limit: Limit, subject: string, db: Db = getDb()): Promise<boolean> {
  const key = keyFor(limit, subject);
  // One statement, so two requests at the same moment cannot both read the old count.
  const rows = await db.execute<{ hits: number }>(sql`
    insert into rate_limit_hits (key, window_started_at, hits) values (${key}, now(), 1)
    on conflict (key) do update set
      hits = case when rate_limit_hits.window_started_at < now() - make_interval(secs => ${limit.windowSeconds})
        then 1 else rate_limit_hits.hits + 1 end,
      window_started_at = case when rate_limit_hits.window_started_at < now() - make_interval(secs => ${limit.windowSeconds})
        then now() else rate_limit_hits.window_started_at end
    returning hits`);
  return Number(rows[0].hits) <= limit.max;
}

// For actions: refuses with a plain message once the limit is passed.
export async function assertWithinLimit(limit: Limit, subject: string, db: Db = getDb()): Promise<void> {
  if (!(await hit(limit, subject, db))) {
    const minutes = Math.round(limit.windowSeconds / 60);
    throw new InputError(`Too many tries. Please wait up to ${minutes} minutes and try again.`);
  }
}
