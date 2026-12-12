// Picks a username the school does not use yet: "grace", then "grace2", "grace3"…
// Used when an Administrator leaves the username empty, and for parent accounts made from
// guardians' emails.
import { like } from "drizzle-orm";
import { users } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { usernameFromEmail } from "@/features/auth/identifiers";

export async function freeUsername(tx: TenantTx, email: string): Promise<string> {
  const base = usernameFromEmail(email);
  const taken = new Set((await tx.select({ u: users.username }).from(users).where(like(users.username, `${base}%`))).map((r) => r.u));
  return nextFreeUsername(base, taken);
}

// The first of "base", "base2", "base3"… not in `taken`. Pure, so a bulk job can reuse it.
export function nextFreeUsername(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}${n}`)) return `${base}${n}`;
}
