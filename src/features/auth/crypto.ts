// Random tokens and hashing for invitation and reset links and session cookies.
// Only hashes are stored, so someone reading the database cannot sign in as anyone.
import { createHash, randomBytes } from "node:crypto";

// 32 random bytes, URL-safe. Used for invitation and reset links and session cookies.
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
