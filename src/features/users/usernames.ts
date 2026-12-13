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
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}${n}`)) return `${base}${n}`;
}
