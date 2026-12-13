// The result link viewer: no sign-in (role matrix A09 "Result Link Viewer"; brief 15.3).
// Order of checks: the link exists → not revoked → not locked → not expired → last four digits
// of a guardian's phone (lock after 5 wrong) → results approved → fee block. Every open, wrong
// entry, lock and fee block is logged on the link (Figma A07.17).
//
// CROSS-SCHOOL ACCESS: a visitor only has the token, so findLink() looks it up by its hash with
// the owner connection, the same way sign-in does. Everything after that runs in withSchool()
// with the link's own school, so a token only ever opens its own school's data.
import { eq, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { guardians, pupils, resultLinkEvents, resultLinks, schoolProfiles, schools } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { schoolNow } from "@/features/attendance/settings";
import { blockedPupils } from "@/features/fees/block";
import { bankDetails } from "@/features/fees/emails";
import { readSigned, signValue } from "@/features/notices/secret";
import { approvedPupilCard, type ClassCards } from "@/features/reports/cards";
import { digitsMatch, hashLinkToken, linkState, MAX_DIGIT_ATTEMPTS, PASS_MINUTES } from "./rules";

const VISITOR = { userId: null, name: "Visitor" };
const SYSTEM = { userId: null, name: "System" };

async function findLink(token: string, db: Db): Promise<{ id: string; schoolId: string } | null> {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
  const [row] = await db
    .select({ id: resultLinks.id, schoolId: resultLinks.schoolId })
    .from(resultLinks)
    .where(eq(resultLinks.tokenHash, hashLinkToken(token)));
  return row ?? null;
}

// S26: which school's address the link opens at (the page moves there before anything else).
export async function resultLinkSchoolSlug(token: string, db: Db = getDb()): Promise<string | null> {
  const found = await findLink(token, db);
  if (!found) return null;
  const [school] = await db.select({ slug: schools.slug }).from(schools).where(eq(schools.id, found.schoolId));
  return school?.slug ?? null;
}

async function note(tx: TenantTx, schoolId: string, linkId: string, event: "opened" | "wrong_digits" | "locked" | "fee_blocked", by = VISITOR) {
  await tx.insert(resultLinkEvents).values({ schoolId, linkId, event, byUserId: by.userId, byName: by.name });
}

export type ViewSchool = { name: string; theme: string };

export type ViewState =
  | { kind: "unknown" }
  | { kind: "revoked" | "locked" | "expired"; school: ViewSchool }
  | { kind: "ask"; school: ViewSchool; attemptsLeft: number }
  | { kind: "not_ready"; school: ViewSchool }
  | { kind: "blocked"; school: ViewSchool; amount: number; bank: Awaited<ReturnType<typeof bankDetails>> }
  | { kind: "card"; school: ViewSchool; data: ClassCards };

async function schoolFor(tx: TenantTx): Promise<ViewSchool> {
  const [school] = await tx.select({ name: schools.name }).from(schools);
  const [profile] = await tx.select({ theme: schoolProfiles.theme }).from(schoolProfiles);
  return { name: school?.name ?? "", theme: profile?.theme ?? "indigo" };
}

// The pass a browser gets after the right digits: "<linkId>.<expiry ms>", signed.
export function makePass(linkId: string, now = new Date()): string {
  return signValue(`${linkId}.${now.getTime() + PASS_MINUTES * 60_000}`);
}

function passIsFor(pass: string | undefined, linkId: string, now: Date): boolean {
  const value = pass ? readSigned(pass) : null;
  if (!value) return false;
  const [id, until] = value.split(".");
  return id === linkId && Number(until) > now.getTime();
}

// What the link page shows. With a valid pass it is the card (or the fee notice).
export async function viewResultLink(token: string, pass: string | undefined, now = new Date(), db: Db = getDb()): Promise<ViewState> {
  const found = await findLink(token, db);
  if (!found) return { kind: "unknown" };
  return withSchool(
    found.schoolId,
    async (tx) => {
      const [link] = await tx.select().from(resultLinks).where(eq(resultLinks.id, found.id));
      const school = await schoolFor(tx);
      const state = linkState(link, (await schoolNow(tx, now)).clock.day);
      if (state !== "active") return { kind: state, school };
      if (!passIsFor(pass, link.id, now)) return { kind: "ask", school, attemptsLeft: MAX_DIGIT_ATTEMPTS - link.failedAttempts };
      return showCard(tx, link.id, link.pupilId, link.termId, school, token, now);
    },
    db,
  );
}

async function showCard(tx: TenantTx, linkId: string, pupilId: string, termId: string, school: ViewSchool, token: string, now: Date): Promise<ViewState> {
  // Brief 15.3: "the fee block is checked at open time, after the second check".
  const owing = (await blockedPupils(tx, [pupilId], now)).get(pupilId);
  if (owing !== undefined) return { kind: "blocked", school, amount: owing, bank: await bankDetails(tx) };
  const data = await approvedPupilCard(tx, pupilId, termId, (_id, version) => `/r/${token}/photo?v=${version}`);
  if (!data) return { kind: "not_ready", school };
  return { kind: "card", school, data };
}

export type DigitsResult = { ok: true; pass: string } | { ok: false; error: string };

// The second check. Right digits: the open is logged and a pass is given. Wrong: counted, and
// the fifth wrong entry locks the link until staff unlock or re-issue it.
export async function checkLinkDigits(token: string, digits: string, now = new Date(), db: Db = getDb()): Promise<DigitsResult> {
  const found = await findLink(token, db);
  if (!found) return { ok: false, error: "This link does not work." };
  return withSchool(
    found.schoolId,
    async (tx) => {
      // FOR UPDATE: two quick wrong entries at once still count as two.
      const [link] = await tx.select().from(resultLinks).where(eq(resultLinks.id, found.id)).for("update");
      if (linkState(link, (await schoolNow(tx, now)).clock.day) !== "active") return { ok: false, error: "This link no longer works." };
      const [pupil] = await tx.select({ familyId: pupils.familyId }).from(pupils).where(eq(pupils.id, link.pupilId));
      const phones = (await tx.select({ phone: guardians.phone }).from(guardians).where(eq(guardians.familyId, pupil.familyId))).map((g) => g.phone);

      if (!digitsMatch(digits, phones)) {
        const failed = link.failedAttempts + 1;
        const locks = failed >= MAX_DIGIT_ATTEMPTS;
        await tx
          .update(resultLinks)
          .set({ failedAttempts: failed, lockedAt: locks ? now : null })
          .where(eq(resultLinks.id, link.id));
        await note(tx, found.schoolId, link.id, "wrong_digits");
        if (locks) {
          await note(tx, found.schoolId, link.id, "locked", SYSTEM);
          return { ok: false, error: "Those digits are wrong. The link is now locked: please contact the school." };
        }
        const left = MAX_DIGIT_ATTEMPTS - failed;
        return { ok: false, error: `Those digits are wrong. ${left} attempt${left === 1 ? "" : "s"} left.` };
      }

      await tx
        .update(resultLinks)
        .set({ openCount: sql`${resultLinks.openCount} + 1`, lastOpenedAt: now })
        .where(eq(resultLinks.id, link.id));
      await note(tx, found.schoolId, link.id, "opened");
      if ((await blockedPupils(tx, [link.pupilId], now)).has(link.pupilId)) await note(tx, found.schoolId, link.id, "fee_blocked", SYSTEM);
      return { ok: true, pass: makePass(link.id, now) };
    },
    db,
  );
}

// The pupil photo on the card, for a browser holding a pass for this link.
export async function linkPhoto(token: string, pass: string | undefined, now = new Date(), db: Db = getDb()): Promise<Buffer | null> {
  const found = await findLink(token, db);
  if (!found) return null;
  return withSchool(
    found.schoolId,
    async (tx) => {
      const [link] = await tx.select().from(resultLinks).where(eq(resultLinks.id, found.id));
      if (linkState(link, (await schoolNow(tx, now)).clock.day) !== "active" || !passIsFor(pass, link.id, now)) return null;
      const [row] = await tx.select({ photo: pupils.photo }).from(pupils).where(eq(pupils.id, link.pupilId));
      return row?.photo ?? null;
    },
    db,
  );
}
