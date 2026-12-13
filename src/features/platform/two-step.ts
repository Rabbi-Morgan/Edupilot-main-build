// Two-step sign-in for the Platform Console (plan S19, owner's choice: an authenticator app).
// After the password (accounts.ts) the session is half-open; it opens the console only after a
// code from the authenticator app, or one of the ten recovery codes. The first time, the person
// scans a QR code to set the app up and is shown the recovery codes once.
//
// CENTRAL PLATFORM DATA: platform_* tables on the owner connection, never withSchool().
import { and, eq, isNull } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, type Db } from "@/db/client";
import { platformOwners } from "@/db/schema";
import { sha256 } from "@/features/auth/crypto";
import { decryptSecret, encryptSecret } from "@/features/notices/secret";
import { InputError } from "@/lib/input-error";
import { LOCK_MINUTES, MAX_FAILED, verifyOwnerSession, type PendingOwner } from "./accounts";
import { recordPlatformAudit } from "./audit";
import { matchCode, newRecoveryCodes, newSecret, normaliseRecoveryCode, otpauthUri } from "./totp";

const MINUTE = 60_000;

export type SetupDetails = { secret: string; qrDataUrl: string };

// The QR code to scan the first time. The secret is saved (encrypted) straight away, so a page
// reload shows the same QR code; it counts only once a code from it is accepted.
export async function twoStepSetup(pending: PendingOwner, db: Db = getDb()): Promise<SetupDetails> {
  if (pending.twoStepOn) throw new InputError("Two-step sign-in is already set up.");
  const [row] = await db.select({ totpSecret: platformOwners.totpSecret }).from(platformOwners).where(eq(platformOwners.id, pending.id));
  let secret = row?.totpSecret ? decryptSecret(row.totpSecret) : "";
  if (!secret) {
    secret = newSecret();
    await db
      .update(platformOwners)
      .set({ totpSecret: encryptSecret(secret) })
      .where(and(eq(platformOwners.id, pending.id), isNull(platformOwners.totpEnabledAt)));
  }
  const qrDataUrl = await QRCode.toDataURL(otpauthUri(secret, pending.email), { margin: 1, width: 200 });
  return { secret, qrDataUrl };
}

// First time: the code from the newly scanned app turns two-step on, opens this session and
// returns the recovery codes, shown once.
export async function confirmTwoStepSetup(pending: PendingOwner, code: string, now = new Date(), db: Db = getDb()): Promise<string[]> {
  if (pending.twoStepOn) throw new InputError("Two-step sign-in is already set up.");
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(platformOwners).where(eq(platformOwners.id, pending.id)).for("update");
    if (!row?.totpSecret) throw new InputError("Reload the page to see the QR code again.");
    const step = matchCode(decryptSecret(row.totpSecret), code, now, row.totpLastStep);
    if (step === null) throw new InputError("That code does not match. Check the app shows Edupilot Console and try the newest code.");
    const codes = newRecoveryCodes();
    await tx
      .update(platformOwners)
      .set({ totpEnabledAt: now, totpLastStep: step, recoveryCodeHashes: codes.map((c) => sha256(c)), failedAttempts: 0 })
      .where(eq(platformOwners.id, pending.id));
    await verifyOwnerSession(tx, pending.sessionId, now);
    await recordPlatformAudit(tx, { owner: pending, action: "owner.two_step_on", summary: "Set up two-step sign-in with an authenticator app" });
    await recordPlatformAudit(tx, { owner: pending, action: "owner.signed_in", summary: "Signed in to the Platform Console" });
    return codes;
  });
}

// Every later sign-in: a code from the app, or a recovery code (used up). Wrong codes count
// towards the same lock as wrong passwords.
export async function passSecondStep(pending: PendingOwner, code: string, now = new Date(), db: Db = getDb()): Promise<void> {
  if (!pending.twoStepOn) throw new InputError("Set up two-step sign-in first.");
  const wrong = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(platformOwners).where(eq(platformOwners.id, pending.id)).for("update");
    if (!row?.totpSecret) throw new InputError("Two-step sign-in is not set up.");
    if (row.lockedUntil && row.lockedUntil > now) throw new InputError(`Too many wrong codes. Try again after ${LOCK_MINUTES} minutes.`);

    const step = matchCode(decryptSecret(row.totpSecret), code, now, row.totpLastStep);
    if (step !== null) {
      await tx.update(platformOwners).set({ totpLastStep: step, failedAttempts: 0 }).where(eq(platformOwners.id, row.id));
      await verifyOwnerSession(tx, pending.sessionId, now);
      await recordPlatformAudit(tx, { owner: pending, action: "owner.signed_in", summary: "Signed in to the Platform Console" });
      return null;
    }
    const recovery = sha256(normaliseRecoveryCode(code));
    if (row.recoveryCodeHashes.includes(recovery)) {
      const left = row.recoveryCodeHashes.filter((h) => h !== recovery);
      await tx.update(platformOwners).set({ recoveryCodeHashes: left, failedAttempts: 0 }).where(eq(platformOwners.id, row.id));
      await verifyOwnerSession(tx, pending.sessionId, now);
      await recordPlatformAudit(tx, {
        owner: pending,
        action: "owner.signed_in",
        summary: `Signed in with a recovery code (${left.length} left)`,
      });
      return null;
    }
    const failed = row.failedAttempts + 1;
    if (failed >= MAX_FAILED) {
      await tx
        .update(platformOwners)
        .set({ failedAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * MINUTE) })
        .where(eq(platformOwners.id, row.id));
      await recordPlatformAudit(tx, { owner: pending, action: "owner.locked", summary: `Locked for ${LOCK_MINUTES} minutes after ${MAX_FAILED} wrong codes` });
    } else {
      await tx.update(platformOwners).set({ failedAttempts: failed }).where(eq(platformOwners.id, row.id));
      await recordPlatformAudit(tx, { owner: pending, action: "owner.sign_in_failed", summary: "Failed sign-in, wrong code" });
    }
    return "That code does not match. Use the newest code in the app, or a recovery code.";
  });
  // Thrown after the commit, so the failed-attempt count is saved.
  if (wrong) throw new InputError(wrong);
}
