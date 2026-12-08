// Environment config. Every server module reads settings through getEnv(), never
// process.env directly, so a missing value fails in one place with one clear message.
// Kept hand-written (no zod) because there is only one variable today; see docs/DECISIONS.md.

export type Env = {
  DATABASE_URL: string;
};

const REQUIRED = ["DATABASE_URL"] as const;

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

// Takes the source as a parameter so tests can pass a fake environment.
export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  const missing = REQUIRED.filter((key) => !source[key]?.trim());
  if (missing.length > 0) {
    throw new EnvError(
      `Missing environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. ` +
        "Copy .env.example to .env.local and fill in the value, then restart.",
    );
  }

  const databaseUrl = source.DATABASE_URL!.trim();
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    throw new EnvError(
      "DATABASE_URL must start with postgres:// or postgresql://. Check .env.local.",
    );
  }

  return { DATABASE_URL: databaseUrl };
}

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= readEnv();
  return cached;
}
