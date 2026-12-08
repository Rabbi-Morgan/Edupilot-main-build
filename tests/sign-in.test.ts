// Passwordless sign-in: link and 6-digit code, expiry, one use, attempt limit.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { auditLog, signInTokens } from "@/db/schema";
import { findSession } from "@/features/auth/sessions";
import { requestSignIn, signInWithCode, signInWithLink } from "@/features/auth/sign-in";
import { devOutbox } from "@/features/email/send";
import { createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

function lastEmail() {
  const mail = devOutbox()[0];
  const link = /token=([A-Za-z0-9_-]+)/.exec(mail.text)![1];
  const code = /code on the sign-in page: (\d{6})/.exec(mail.text)![1];
  return { mail, link, code };
}

describe("sign-in", () => {
  let t: TestDatabase;
  let schoolId: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    schoolId = (await createSchool(t.db, "signin")).id;
    await createUser(t.db, schoolId, { email: "grace@t.ng", name: "Grace Adeyemi", status: "invited" });
    await createUser(t.db, schoolId, { email: "off@t.ng", status: "disabled" });
  });

  beforeEach(async () => {
    devOutbox().length = 0;
    await t.db.delete(signInTokens);
  });

  afterAll(async () => {
    await t?.drop();
  });

  it("sends one email holding both a link and a code", async () => {
    await requestSignIn(t.db, "  Grace@T.ng ");
    expect(devOutbox()).toHaveLength(1);
    const { mail } = lastEmail();
    expect(mail.to).toBe("grace@t.ng");
    expect(mail.subject).toContain("School signin");
  });

  it("sends nothing for an unknown or disabled email", async () => {
    await requestSignIn(t.db, "nobody@t.ng");
    await requestSignIn(t.db, "off@t.ng");
    expect(devOutbox()).toHaveLength(0);
  });

  it("the link signs in once, opens a session and activates the account", async () => {
    await requestSignIn(t.db, "grace@t.ng");
    const { link } = lastEmail();
    const first = await signInWithLink(t.db, link, "Mozilla/5.0 (Windows NT 10.0) Chrome/120");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const session = await findSession(t.db, first.sessionToken);
    expect(session).toMatchObject({ fullName: "Grace Adeyemi", schoolId });

    const second = await signInWithLink(t.db, link, null);
    expect(second).toEqual({ ok: false, reason: "invalid" });
  });

  it("the code signs in too", async () => {
    await requestSignIn(t.db, "grace@t.ng");
    const { code } = lastEmail();
    const result = await signInWithCode(t.db, "GRACE@t.ng", code, null);
    expect(result.ok).toBe(true);
  });

  it("an expired link does not work", async () => {
    await requestSignIn(t.db, "grace@t.ng");
    const { link } = lastEmail();
    await t.db.update(signInTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await signInWithLink(t.db, link, null)).toEqual({ ok: false, reason: "invalid" });
  });

  it("five wrong codes block the email, even the right code afterwards, and are audited", async () => {
    await requestSignIn(t.db, "grace@t.ng");
    const { code } = lastEmail();
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) {
      expect(await signInWithCode(t.db, "grace@t.ng", wrong, null)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await signInWithCode(t.db, "grace@t.ng", wrong, null)).toEqual({ ok: false, reason: "blocked" });
    expect((await signInWithCode(t.db, "grace@t.ng", code, null)).ok).toBe(false);

    const blocked = await t.db.select().from(auditLog).where(eq(auditLog.action, "auth.code_blocked"));
    expect(blocked).toHaveLength(1);
    expect(blocked[0].result).toBe("blocked");
  });

  it("sends at most 3 emails per 10 minutes", async () => {
    for (let i = 0; i < 5; i++) await requestSignIn(t.db, "grace@t.ng");
    expect(devOutbox()).toHaveLength(3);
  });
});
