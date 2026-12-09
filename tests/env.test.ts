import { describe, expect, it } from "vitest";
import { EnvError, readEnv } from "@/config/env";

describe("environment validation", () => {
  it("fails with a clear message when DATABASE_URL is missing", () => {
    expect(() => readEnv({})).toThrow(EnvError);
    expect(() => readEnv({})).toThrow(
      "Missing environment variable: DATABASE_URL. Copy .env.example to .env.local",
    );
  });

  it("treats a blank value as missing", () => {
    expect(() => readEnv({ DATABASE_URL: "   " })).toThrow("Missing environment variable");
  });

  it("rejects a value that is not a Postgres URL", () => {
    expect(() => readEnv({ DATABASE_URL: "mysql://x" })).toThrow(
      "DATABASE_URL must start with postgres://",
    );
  });

  it("returns the values, with development defaults for the optional ones", () => {
    expect(readEnv({ DATABASE_URL: "postgres://u:p@localhost:5432/db" })).toEqual({
      DATABASE_URL: "postgres://u:p@localhost:5432/db",
      APP_URL: "http://localhost:3000",
      EMAIL_FROM: "Edupilot <no-reply@localhost>",
      RESEND_API_KEY: undefined,
      CRON_SECRET: undefined,
      SECRETS_KEY: undefined,
      IS_PRODUCTION: false,
    });
  });

  it("in production, also requires the email settings so real emails can go out", () => {
    expect(() =>
      readEnv({ NODE_ENV: "production", DATABASE_URL: "postgres://u:p@h:5432/db" }),
    ).toThrow("Missing environment variables: APP_URL, EMAIL_FROM, RESEND_API_KEY");
  });
});
