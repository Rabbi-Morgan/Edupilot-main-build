// Staff and parent passwords: rules and hashing.
//
// Hashing: argon2id, built into Node 24 (`crypto.argon2`), so no library is needed. Settings are
// OWASP's recommended minimum (19 MiB memory, 2 passes, 1 lane). The stored value is the usual
// "PHC" text, e.g. $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>, so the settings can be raised
// later and old hashes still check. Plain passwords are never stored or logged.
import { argon2 as argon2Callback, randomBytes, timingSafeEqual } from "node:crypto";
import { isCommonPassword } from "./common-passwords";
import { MIN_PASSWORD } from "./password-rules";

export { MIN_PASSWORD };
const MAX_PASSWORD = 200;

const MEMORY_KIB = 19_456;
const PASSES = 2;
const LANES = 1;
const TAG_BYTES = 32;

function argon2id(password: string, salt: Buffer, memory: number, passes: number, lanes: number, tagLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    argon2Callback("argon2id", { message: password, nonce: salt, memory, passes, parallelism: lanes, tagLength }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );
}

const b64 = (bytes: Buffer) => bytes.toString("base64").replace(/=+$/, "");

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await argon2id(password, salt, MEMORY_KIB, PASSES, LANES, TAG_BYTES);
  return `$argon2id$v=19$m=${MEMORY_KIB},t=${PASSES},p=${LANES}$${b64(salt)}$${b64(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const match = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(stored);
  if (!match) return false;
  const [, m, t, p, salt, hash] = match;
  const expected = Buffer.from(hash, "base64");
  const actual = await argon2id(password, Buffer.from(salt, "base64"), Number(m), Number(t), Number(p), expected.length);
  // Same time whatever matches, so timing cannot reveal how close a guess was.
  return timingSafeEqual(actual, expected);
}

// Checked when nobody matches the identifier, so a wrong username takes as long as a wrong
// password and timing cannot tell them apart.
let dummyHash: Promise<string> | null = null;
export async function verifyAgainstNothing(password: string): Promise<void> {
  dummyHash ??= hashPassword("not a real password, only for timing");
  await verifyPassword(password, await dummyHash);
}

// The only rules (brief): at least 10 characters and not a common password. No forced mix of
// character types: long passwords beat clever rules.
export function passwordProblem(password: string, person: { username?: string; email?: string } = {}): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (password.length > MAX_PASSWORD) return "That password is too long.";
  const lower = password.toLowerCase();
  const own = [person.username, person.email, person.email?.split("@")[0]].filter((v): v is string => Boolean(v));
  if (isCommonPassword(lower) || own.some((v) => lower === v.toLowerCase())) {
    return "That password is too easy to guess. Choose another.";
  }
  return null;
}
