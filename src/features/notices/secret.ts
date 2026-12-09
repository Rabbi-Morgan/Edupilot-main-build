// Encrypts a school's SMS / WhatsApp provider key before it is stored (brief section 12:
// "credentials are entered in school settings and stored encrypted"). AES-256-GCM from Node's
// own crypto module: no library. The key comes from SECRETS_KEY (see .env.example).
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/config/env";
import { InputError } from "@/lib/input-error";

function key(): Buffer {
  const env = getEnv();
  if (env.SECRETS_KEY) {
    const bytes = Buffer.from(env.SECRETS_KEY, "base64");
    if (bytes.length !== 32) throw new Error("SECRETS_KEY must be 32 random bytes in base64.");
    return bytes;
  }
  if (env.IS_PRODUCTION) {
    throw new InputError("The server has no SECRETS_KEY, so provider keys cannot be saved. Ask the person who runs the server to set it.");
  }
  // Development only: a fixed key, so a dev database works without extra setup.
  return createHash("sha256").update("edupilot-development-only").digest();
}

// "v1:<iv>:<tag>:<data>", all base64.
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

export function decryptSecret(stored: string): string {
  const [version, iv, tag, data] = stored.split(":");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unreadable stored secret.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

// A tamper-proof stamp for a short value kept in a cookie (S11 result links: "this browser passed
// the second check"). HMAC-SHA256 with the same key.
export function signValue(value: string): string {
  return `${value}.${createHmac("sha256", key()).update(value).digest("base64url")}`;
}

// The value, if the stamp is genuine; otherwise null.
export function readSigned(signed: string): string | null {
  const at = signed.lastIndexOf(".");
  if (at < 0) return null;
  const value = signed.slice(0, at);
  const expected = Buffer.from(signValue(value));
  const given = Buffer.from(signed);
  return expected.length === given.length && timingSafeEqual(expected, given) ? value : null;
}
