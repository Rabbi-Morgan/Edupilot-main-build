// Environment config. Every server module reads settings through getEnv(), never
// process.env directly, so a missing value fails in one place with one clear message.
// Kept hand-written (no zod) because there are only a few variables; see docs/DECISIONS.md.

export type Env = {
  DATABASE_URL: string;
  // Public address of the app, used to build invitation and reset links in emails.
  APP_URL: string;
  // S26. The domain schools live under ("edu-pilot.net": wakefield.edu-pilot.net, app., console.,
  // practice.). Without it the app is one site at APP_URL, as before S26.
  ROOT_DOMAIN: string | undefined;
  // Email sending. Without RESEND_API_KEY, emails go to the dev inbox (/dev/mail).
  EMAIL_FROM: string;
  RESEND_API_KEY: string | undefined;
  // S10. Called by the scheduler on /jobs/tick ("Authorization: Bearer <CRON_SECRET>"). Without
  // it the URL refuses every call; in development the app runs the tick itself.
  CRON_SECRET: string | undefined;
  // S10. 32 random bytes, base64. Encrypts each school's SMS / WhatsApp provider key. Without it
  // (development only) a fixed development key is used; production refuses to save keys.
  SECRETS_KEY: string | undefined;
  // S17. Where server error alerts go (the owner). Without it, errors are only recorded and logged.
  ALERT_EMAIL: string | undefined;
  IS_PRODUCTION: boolean;
};

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

function missingMessage(keys: string[]) {
  return (
    `Missing environment variable${keys.length > 1 ? "s" : ""}: ${keys.join(", ")}. ` +
    "Copy .env.example to .env.local and fill in the value, then restart."
  );
}

// Takes the source as a parameter so tests can pass a fake environment.
export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  const value = (key: string) => source[key]?.trim() || undefined;
  const isProduction = source.NODE_ENV === "production";

  // In production real emails must go out, so the email settings become required too.
  const required = isProduction
    ? ["DATABASE_URL", "APP_URL", "EMAIL_FROM", "RESEND_API_KEY"]
    : ["DATABASE_URL"];
  const missing = required.filter((key) => !value(key));
  if (missing.length > 0) throw new EnvError(missingMessage(missing));

  const databaseUrl = value("DATABASE_URL")!;
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    throw new EnvError("DATABASE_URL must start with postgres:// or postgresql://. Check .env.local.");
  }

  const appUrl = (value("APP_URL") ?? "http://localhost:3000").replace(/\/$/, "");
  if (!/^https?:\/\//.test(appUrl)) {
    throw new EnvError("APP_URL must start with http:// or https://. Check .env.local.");
  }

  const rootDomain = value("ROOT_DOMAIN")?.toLowerCase().replace(/^\.+|\.+$/g, "");
  if (rootDomain !== undefined && !/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(rootDomain)) {
    throw new EnvError("ROOT_DOMAIN must be a domain name only, like edu-pilot.net (no https://). Check .env.local.");
  }

  return {
    DATABASE_URL: databaseUrl,
    APP_URL: appUrl,
    ROOT_DOMAIN: rootDomain || undefined,
    EMAIL_FROM: value("EMAIL_FROM") ?? "Edupilot <no-reply@localhost>",
    RESEND_API_KEY: value("RESEND_API_KEY"),
    CRON_SECRET: value("CRON_SECRET"),
    SECRETS_KEY: value("SECRETS_KEY"),
    ALERT_EMAIL: value("ALERT_EMAIL"),
    IS_PRODUCTION: isProduction,
  };
}

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= readEnv();
  return cached;
}
