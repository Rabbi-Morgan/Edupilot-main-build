// Random tokens and hashing for sign-in links, codes and session cookies.
// Only hashes are stored, so someone reading the database cannot sign in as anyone.
import { createHash, randomBytes, randomInt } from "node:crypto";

// 32 random bytes, URL-safe. Used for sign-in links and session cookies.
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

// 6 digits, leading zeros kept ("004215").
export function randomCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

// Codes are short, so each one is hashed together with its token id: two tokens with the
// same code never share a hash.
export function hashCode(tokenId: string, code: string): string {
  return sha256(`${tokenId}:${code}`);
}
