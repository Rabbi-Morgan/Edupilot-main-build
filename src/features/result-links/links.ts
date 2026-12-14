// Result links for staff (Figma A07.15 list, A07.16 create, A07.17 detail; brief 15.3).
// Administrator and Administration create, share, unlock, revoke and re-issue
// (result_links.manage); the Director sees them and can revoke (result_links.view).
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { schools, classArms, classes, guardians, pupils, resultLinkEvents, resultLinks, type ResultLinkEvent } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { schoolNow } from "@/features/attendance/settings";
import { decryptSecret, encryptSecret } from "@/features/notices/secret";
import { assertCan, can, ForbiddenError, type Actor } from "@/features/permissions/actor";
import { allTerms, reportTerm, type ReportTerm } from "@/features/reports/access";
import { armInfo } from "@/features/results/access";
import { armDisplayName } from "@/features/setup/arm-label";
import { parseDate } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";
import { formatPhone } from "@/lib/phone";
import { schoolOrigin } from "@/features/school-address/server";
import { hashLinkToken, linkState, newLinkToken, shareMessage, whatsAppLink, type LinkState } from "./rules";

export function mayOpenResultLinks(actor: Actor): boolean {
  return can(actor, "result_links.view") || can(actor, "result_links.manage");
}

function assertView(actor: Actor) {
  if (!mayOpenResultLinks(actor)) throw new ForbiddenError("result_links.view");
}

// S26: at the school's own address (row-level security returns only this school's row).
async function linkUrl(tx: TenantTx, token: string): Promise<string> {
  const [school] = await tx.select({ slug: schools.slug }).from(schools);
  return `${schoolOrigin(school.slug)}/r/${token}`;
}

async function logEvent(tx: TenantTx, schoolId: string, linkId: string, event: ResultLinkEvent, by: { userId: string | null; name: string }, detail = "") {
  await tx.insert(resultLinkEvents).values({ schoolId, linkId, event, byUserId: by.userId, byName: by.name, detail });
}

async function insertLink(tx: TenantTx, actor: Actor, pupilId: string, termId: string, expiresOn: string): Promise<string> {
  const token = newLinkToken();
  const [row] = await tx
    .insert(resultLinks)
    .values({ schoolId: actor.schoolId, pupilId, termId, tokenHash: hashLinkToken(token), tokenEncrypted: encryptSecret(token), expiresOn, createdBy: actor.userId })
    .returning({ id: resultLinks.id });
  await logEvent(tx, actor.schoolId, row.id, "created", { userId: actor.userId, name: actor.fullName });
  return row.id;
}

// --- List (A07.15) --------------------------------------------------------------------------

export type LinkRow = {
  id: string;
  pupilName: string;
  className: string;
  expiresOn: string;
  openCount: number;
  failedAttempts: number;
  state: LinkState;
};

export type LinkList = {
  term: ReportTerm;
  terms: ReportTerm[];
  rows: LinkRow[];
  counts: { active: number; opened: number; locked: number; revoked: number };
};

export async function listResultLinks(actor: Actor, termId: string | undefined, now = new Date(), db: Db = getDb()): Promise<LinkList> {
  assertView(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { term, terms } = await reportTerm(tx, termId);
      const today = (await schoolNow(tx, now)).clock.day;
      const rows = await tx
        .select({
          id: resultLinks.id,
          firstName: pupils.firstName,
          lastName: pupils.lastName,
          className: classes.name,
          armName: classArms.name,
          expiresOn: resultLinks.expiresOn,
          openCount: resultLinks.openCount,
          failedAttempts: resultLinks.failedAttempts,
          lockedAt: resultLinks.lockedAt,
          revokedAt: resultLinks.revokedAt,
        })
        .from(resultLinks)
        .innerJoin(pupils, eq(pupils.id, resultLinks.pupilId))
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .where(eq(resultLinks.termId, term.id))
        .orderBy(classes.name, classArms.name, pupils.firstName, desc(resultLinks.createdAt));
      const list: LinkRow[] = rows.map((r) => ({
        id: r.id,
        pupilName: `${r.firstName} ${r.lastName}`,
        className: r.className && r.armName ? armDisplayName(r.className, r.armName) : "",
        expiresOn: r.expiresOn,
        openCount: r.openCount,
        failedAttempts: r.failedAttempts,
        state: linkState(r, today),
      }));
      return {
        term,
        terms,
        rows: list,
        counts: {
          active: list.filter((r) => r.state === "active").length,
          opened: list.filter((r) => r.openCount > 0).length,
          locked: list.filter((r) => r.state === "locked").length,
          revoked: list.filter((r) => r.state === "revoked").length,
        },
      };
    },
    db,
  );
}

// --- Create (A07.16) ------------------------------------------------------------------------

export type CreateResult = { created: number; alreadyHad: number };

// One link per active pupil of the class for the term. A pupil whose link still works is left
// alone (re-issue it from its page instead), so pressing Create twice does not double up.
export async function createResultLinks(
  actor: Actor,
  input: { armId: string; termId: string; expiresOn: string },
  now = new Date(),
  db: Db = getDb(),
): Promise<CreateResult> {
  assertCan(actor, "result_links.manage");
  const expiresOn = parseDate(input.expiresOn);
  if (!expiresOn) throw new InputError("Enter the date the links stop working.");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const today = (await schoolNow(tx, now)).clock.day;
      if (expiresOn < today) throw new InputError("The expiry date has already passed.");
      const arm = await armInfo(tx, input.armId);
      const term = (await allTerms(tx)).find((t) => t.id === input.termId);
      if (!term) throw new InputError("That term was not found.");
      const kids = await tx
        .select({ id: pupils.id })
        .from(pupils)
        .where(and(eq(pupils.classArmId, arm.id), eq(pupils.status, "active")));
      if (kids.length === 0) throw new InputError(`${arm.label} has no active pupils.`);
      const existing = await tx
        .select({ pupilId: resultLinks.pupilId, revokedAt: resultLinks.revokedAt, lockedAt: resultLinks.lockedAt, expiresOn: resultLinks.expiresOn })
        .from(resultLinks)
        .where(
          and(
            eq(resultLinks.termId, term.id),
            inArray(
              resultLinks.pupilId,
              kids.map((k) => k.id),
            ),
          ),
        );
      const covered = new Set(existing.filter((l) => linkState(l, today) !== "revoked" && linkState(l, today) !== "expired").map((l) => l.pupilId));
      let created = 0;
      for (const kid of kids) {
        if (covered.has(kid.id)) continue;
        await insertLink(tx, actor, kid.id, term.id, expiresOn);
        created += 1;
      }
      await auditAs(tx, actor, {
        action: "result_links.created",
        summary: `Created ${created} result link${created === 1 ? "" : "s"} for ${arm.label} (${term.label})`,
        recordType: "result_links",
        recordLabel: `${arm.label} · ${term.label}`,
        newValue: { created, expiresOn },
      });
      return { created, alreadyHad: covered.size };
    },
    db,
  );
}

// --- Detail (A07.17) ------------------------------------------------------------------------

export type LinkDetail = {
  id: string;
  pupilId: string;
  pupilName: string;
  pupilFirstName: string;
  className: string;
  term: ReportTerm;
  expiresOn: string;
  // The school's today, for the re-issue form.
  today: string;
  state: LinkState;
  failedAttempts: number;
  openCount: number;
  lockedAt: Date | null;
  // Only for those who manage links: the link itself and who it can be sent to.
  url: string | null;
  guardians: { id: string; name: string; phone: string }[];
  events: { id: string; event: ResultLinkEvent; byName: string; detail: string; at: Date }[];
};

async function loadLink(tx: TenantTx, linkId: string) {
  const [link] = await tx.select().from(resultLinks).where(eq(resultLinks.id, linkId));
  if (!link) throw new InputError("That result link was not found.");
  return link;
}

export async function getResultLink(actor: Actor, linkId: string, now = new Date(), db: Db = getDb()): Promise<LinkDetail> {
  assertView(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const link = await loadLink(tx, linkId);
      const today = (await schoolNow(tx, now)).clock.day;
      const [pupil] = await tx
        .select({ firstName: pupils.firstName, lastName: pupils.lastName, familyId: pupils.familyId, className: classes.name, armName: classArms.name })
        .from(pupils)
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .where(eq(pupils.id, link.pupilId));
      const term = (await allTerms(tx)).find((t) => t.id === link.termId)!;
      const manages = can(actor, "result_links.manage");
      const people = manages
        ? await tx.select({ id: guardians.id, name: guardians.fullName, phone: guardians.phone }).from(guardians).where(eq(guardians.familyId, pupil.familyId)).orderBy(desc(guardians.isPrimary), guardians.fullName)
        : [];
      const events = await tx
        .select({ id: resultLinkEvents.id, event: resultLinkEvents.event, byName: resultLinkEvents.byName, detail: resultLinkEvents.detail, at: resultLinkEvents.createdAt })
        .from(resultLinkEvents)
        .where(eq(resultLinkEvents.linkId, link.id))
        .orderBy(resultLinkEvents.createdAt);
      return {
        id: link.id,
        pupilId: link.pupilId,
        pupilName: `${pupil.firstName} ${pupil.lastName}`,
        pupilFirstName: pupil.firstName,
        className: pupil.className && pupil.armName ? armDisplayName(pupil.className, pupil.armName) : "",
        term,
        expiresOn: link.expiresOn,
        today,
        state: linkState(link, today),
        failedAttempts: link.failedAttempts,
        openCount: link.openCount,
        lockedAt: link.lockedAt,
        url: manages ? await linkUrl(tx, decryptSecret(link.tokenEncrypted)) : null,
        guardians: people.map((g) => ({ ...g, phone: formatPhone(g.phone) })),
        events,
      };
    },
    db,
  );
}

// --- Changes --------------------------------------------------------------------------------

// The Director may revoke too (role matrix: "V, revoke").
export async function revokeResultLink(actor: Actor, linkId: string, db: Db = getDb()): Promise<void> {
  assertView(actor);
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const updated = await tx
        .update(resultLinks)
        .set({ revokedAt: new Date() })
        .where(and(eq(resultLinks.id, linkId), isNull(resultLinks.revokedAt)))
        .returning({ id: resultLinks.id });
      if (updated.length === 0) throw new InputError("That link is already revoked.");
      await logEvent(tx, actor.schoolId, linkId, "revoked", { userId: actor.userId, name: actor.fullName });
      await auditAs(tx, actor, { action: "result_link.revoked", summary: "Revoked a result link", recordType: "result_link", recordId: linkId });
    },
    db,
  );
}

// Figma A07.17: "An Administrator or Officer can unlock it." The count starts again at 0.
export async function unlockResultLink(actor: Actor, linkId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "result_links.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const link = await loadLink(tx, linkId);
      if (!link.lockedAt) throw new InputError("That link is not locked.");
      await tx.update(resultLinks).set({ lockedAt: null, failedAttempts: 0 }).where(eq(resultLinks.id, linkId));
      await logEvent(tx, actor.schoolId, linkId, "unlocked", { userId: actor.userId, name: actor.fullName });
      await auditAs(tx, actor, { action: "result_link.unlocked", summary: "Unlocked a result link", recordType: "result_link", recordId: linkId, oldValue: { failedAttempts: link.failedAttempts } });
    },
    db,
  );
}

// Plan S11: "link expires and can be re-issued". A new link (new token) replaces the old one,
// which is revoked, so a link forwarded to the wrong person stops working.
export async function reissueResultLink(actor: Actor, linkId: string, expiresOnInput: string, now = new Date(), db: Db = getDb()): Promise<string> {
  assertCan(actor, "result_links.manage");
  const expiresOn = parseDate(expiresOnInput);
  if (!expiresOn) throw new InputError("Enter the date the new link stops working.");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const today = (await schoolNow(tx, now)).clock.day;
      if (expiresOn < today) throw new InputError("The expiry date has already passed.");
      const old = await loadLink(tx, linkId);
      if (!old.revokedAt) {
        await tx.update(resultLinks).set({ revokedAt: new Date() }).where(eq(resultLinks.id, old.id));
        await logEvent(tx, actor.schoolId, old.id, "revoked", { userId: actor.userId, name: actor.fullName }, "Replaced by a new link");
      }
      const id = await insertLink(tx, actor, old.pupilId, old.termId, expiresOn);
      await auditAs(tx, actor, {
        action: "result_link.reissued",
        summary: "Re-issued a result link",
        recordType: "result_link",
        recordId: id,
        oldValue: { linkId: old.id, expiresOn: old.expiresOn },
        newValue: { linkId: id, expiresOn },
      });
      return id;
    },
    db,
  );
}

// Brief 15.3: staff send by hand over WhatsApp. The number is the guardian's on record (staff
// cannot type one) and each send is logged with the staff member. Returns the wa.me address.
export async function shareResultLink(actor: Actor, linkId: string, guardianId: string, now = new Date(), db: Db = getDb()): Promise<string> {
  assertCan(actor, "result_links.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const link = await loadLink(tx, linkId);
      const today = (await schoolNow(tx, now)).clock.day;
      if (linkState(link, today) !== "active") throw new InputError("This link no longer works. Re-issue it first.");
      const [pupil] = await tx.select({ firstName: pupils.firstName, familyId: pupils.familyId }).from(pupils).where(eq(pupils.id, link.pupilId));
      const [guardian] = await tx
        .select({ name: guardians.fullName, phone: guardians.phone })
        .from(guardians)
        .where(and(eq(guardians.id, guardianId), eq(guardians.familyId, pupil.familyId)));
      if (!guardian) throw new InputError("That guardian is not in this pupil's family.");
      const term = (await allTerms(tx)).find((t) => t.id === link.termId)!;
      await logEvent(tx, actor.schoolId, link.id, "shared", { userId: actor.userId, name: actor.fullName }, `WhatsApp to ${guardian.name}`);
      return whatsAppLink(
        guardian.phone,
        shareMessage({
          guardianName: guardian.name,
          pupilFirstName: pupil.firstName,
          termLabel: term.termLabel.toLowerCase(),
          schoolName: actor.schoolName,
          url: await linkUrl(tx, decryptSecret(link.tokenEncrypted)),
          expiresOn: formatDay(link.expiresOn),
        }),
      );
    },
    db,
  );
}

// --- Create form choices (A07.16) -----------------------------------------------------------

export async function resultLinkFormChoices(actor: Actor, termId: string | undefined, now = new Date(), db: Db = getDb()) {
  assertCan(actor, "result_links.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { term, terms } = await reportTerm(tx, termId);
      const today = (await schoolNow(tx, now)).clock.day;
      const arms = await tx
        .select({ id: classArms.id, className: classes.name, armName: classArms.name })
        .from(classArms)
        .innerJoin(classes, eq(classes.id, classArms.classId))
        .orderBy(classes.name, classArms.name);
      return { term, terms, today, arms: arms.map((a) => ({ value: a.id, label: armDisplayName(a.className, a.armName) })) };
    },
    db,
  );
}
