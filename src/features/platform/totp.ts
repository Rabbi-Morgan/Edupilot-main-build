// Authenticator app codes (TOTP, RFC 6238): the 6-digit code that changes every 30 seconds in
// Google Authenticator, Microsoft Authenticator, 1Password and the like. Built on Node's own
// crypto (HMAC-SHA1, the setting every authenticator app supports), so no library is needed.
// Pure functions: the database side is in two-step.ts.
import { createHmac, randomBytes } from "node:crypto";

export const STEP_SECONDS = 30;
const DIGITS = 6;
// A code from the step before or after is accepted too, for a phone clock a little out.
const WINDOW = 1;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

// Base32 is how authenticator apps expect the secret (in the QR code or typed by hand).
export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    value = (value << 5) | ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

// 20 random bytes, the size RFC 4226 recommends.
export function newSecret(): string {
  return base32Encode(randomBytes(20));
}

export function stepAt(now: Date): number {
  return Math.floor(now.getTime() / 1000 / STEP_SECONDS);
}

export function codeForStep(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const number = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(number).padStart(DIGITS, "0");
}

// The step the code belongs to, or null if it is wrong. Steps at or before `lastUsedStep` are
// refused, so a code seen over someone's shoulder cannot be used again.
export function matchCode(secret: string, code: string, now: Date, lastUsedStep: number | null): number | null {
  const typed = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(typed)) return null;
  const current = stepAt(now);
  for (let step = current - WINDOW; step <= current + WINDOW; step++) {
    if (lastUsedStep !== null && step <= lastUsedStep) continue;
    if (codeForStep(secret, step) === typed) return step;
  }
  return null;
}

// What the QR code holds: authenticator apps show "Edupilot Console (email)".
export function otpauthUri(secret: string, email: string): string {
  const label = encodeURIComponent(`Edupilot Console:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent("Edupilot Console")}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

// Ten one-time recovery codes like "k7p2-9xqm", for a lost phone.
export function newRecoveryCodes(): string[] {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 10 }, () => {
    const bytes = randomBytes(8);
    const chars = [...bytes].map((b) => letters[b % letters.length]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4)}`;
  });
}

export function normaliseRecoveryCode(code: string): string {
  const clean = code.toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}
