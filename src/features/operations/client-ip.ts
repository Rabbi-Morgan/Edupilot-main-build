// The caller's IP address, for rate limits only (never stored: rate-limit.ts hashes it).
// Vercel and most proxies put the real address first in x-forwarded-for.
import { headers } from "next/headers";

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
