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

  it("returns the values when everything is present", () => {
    expect(readEnv({ DATABASE_URL: "postgres://u:p@localhost:5432/db" })).toEqual({
      DATABASE_URL: "postgres://u:p@localhost:5432/db",
    });
  });
});
