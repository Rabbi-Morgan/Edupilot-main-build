// Practice passwords (owner's choice, S15: email + password as in Figma Q01).
// scrypt is built into Node, so no library is needed. Stored as "salt:hash", both hex.
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { MIN_PASSWORD } from "./limits";

export { MIN_PASSWORD };

const scrypt = promisify(scryptCallback) as (password: string, salt: string, length: number) => Promise<Buffer>;
const KEY_LENGTH = 64;

// The one rule people see: long enough. Long passwords beat clever character rules.
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (password.length > 200) return "That password is too long.";
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, KEY_LENGTH);
  return `${salt}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = await scrypt(password, salt, expected.length);
  // Same time whatever matches, so timing cannot reveal how close a guess was.
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
