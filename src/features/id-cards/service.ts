// S21 pupil ID cards (Figma A05.6): the school's design, the class list with photo and card
// status, printing (which issues the card and logs the print), and reporting a card lost.
// Printing needs pupils.edit (the office); the ID cards switch (Platform Console) turns it off.
import { and, asc, desc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { academicSessions, classArms, classes, idCards, pupils, schoolProfiles, terms } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, ForbiddenError, type Actor } from "@/features/permissions/actor";
import { qrSvg } from "@/features/pupils/families";
import { readFeatures } from "@/features/school-features/read";
import { schoolOf } from "@/features/reports/cards";
import { armDisplayName } from "@/features/setup/arm-label";
import { InputError } from "@/lib/input-error";
export { mayUseIdCards } from "./rules";
import { cardStatus, initialsOf, isCardDesign, newCardToken, pupilQrPayload, validTo, type CardDesign, type CardStatus } from "./rules";

async function assertIdCards(actor: Actor, tx: TenantTx) {
  assertCan(actor, "pupils.edit");
  if (!(await readFeatures(tx)).idCards) throw new ForbiddenError("ID cards, turned off for this school");
}

// Shared with staff-cards.ts (S23).
export { schoolInfo, readDesign };

export type CardSchoolInfo = {
  name: string;
  shortName: string;
  address: string;
  phone: string;
  headName: string;
  theme: string;
  logoUrl: string | null;
  session: string;
  validTo: string;
};

export type PupilCard = {
  pupilId: string;
  firstName: string;
  lastName: string;
  name: string;
  initials: string;
  schoolId: string;
  className: string;
  photoUrl: string | null;
  status: CardStatus;
  // Null until the card is first printed: the card and its QR are made at the first print.
  qrSvg: string | null;
};

async function schoolInfo(tx: TenantTx): Promise<CardSchoolInfo> {
  const school = await schoolOf(tx);
  const [p] = await tx.select({ phone: schoolProfiles.phone }).from(schoolProfiles);
  // The open term's school year, and the month its last term closes.
  const [open] = await tx
    .select({ sessionId: terms.sessionId, session: academicSessions.name })
    .from(terms)
    .innerJoin(academicSessions, eq(academicSessions.id, terms.sessionId))
    .where(eq(terms.status, "open"));
  let last: string | null = null;
  if (open) {
    const [row] = await tx.select({ last: max(terms.closesOn) }).from(terms).where(eq(terms.sessionId, open.sessionId));
    last = row?.last ?? null;
  }
  return {
    name: school.name,
    shortName: school.shortName,
    address: school.address,
    phone: p?.phone ?? "",
    headName: school.headName,
    theme: school.theme,
    logoUrl: school.hasLogo ? `/school/logo?v=${school.logoVersion}` : null,
    session: open?.session ?? "",
    validTo: validTo(last),
  };
}

async function readDesign(tx: TenantTx): Promise<CardDesign> {
  const [row] = await tx.select({ design: schoolProfiles.idCardDesign }).from(schoolProfiles);
  return row && isCardDesign(row.design) ? row.design : "classic";
}

// Pupils of one class (or the given pupils), with their live card.
async function cardsFor(tx: TenantTx, where: { armId?: string; pupilIds?: string[] }, withQr: boolean): Promise<PupilCard[]> {
  const filter = where.pupilIds ? inArray(pupils.id, where.pupilIds) : eq(pupils.classArmId, where.armId ?? "");
  const rows = await tx
    .select({
      id: pupils.id,
      firstName: pupils.firstName,
      lastName: pupils.lastName,
      schoolId: pupils.admissionNumber,
      photoAt: pupils.photoUpdatedAt,
      hasPhoto: sql<boolean>`${pupils.photo} is not null`,
      className: classes.name,
      armName: classArms.name,
    })
    .from(pupils)
    .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
    .leftJoin(classes, eq(classes.id, classArms.classId))
    .where(and(filter, eq(pupils.status, "active")))
    .orderBy(asc(pupils.lastName), asc(pupils.firstName));
  const ids = rows.map((r) => r.id);
  const live = ids.length
    ? await tx
        .select({ pupilId: idCards.pupilId, qrToken: idCards.qrToken, printCount: idCards.printCount, replacesId: idCards.replacesId })
        .from(idCards)
        .where(and(inArray(idCards.pupilId, ids), isNull(idCards.cancelledAt)))
    : [];
  const byPupil = new Map(live.map((c) => [c.pupilId, c]));
  return Promise.all(
    rows.map(async (r) => {
      const card = byPupil.get(r.id) ?? null;
      return {
        pupilId: r.id,
        firstName: r.firstName,
        lastName: r.lastName,
        name: `${r.firstName} ${r.lastName}`,
        initials: initialsOf(r.firstName, r.lastName),
        schoolId: r.schoolId,
        className: r.className && r.armName ? armDisplayName(r.className, r.armName) : "",
        photoUrl: r.hasPhoto ? `/pupils/${r.id}/photo?v=${r.photoAt?.getTime() ?? 0}` : null,
        status: cardStatus(card),
        qrSvg: withQr && card ? await qrSvg(pupilQrPayload(card.qrToken)) : null,
      };
    }),
  );
}

// /pupils/id-cards: the design, and one class's pupils.
export async function getIdCardsPage(actor: Actor, armId: string | undefined, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      await assertIdCards(actor, tx);
      const school = await schoolInfo(tx);
      const design = await readDesign(tx);
      const cards = armId ? await cardsFor(tx, { armId }, false) : [];
      return { school, design, cards, sampleQr: await qrSvg(pupilQrPayload("sample")) };
    },
    db,
  );
}

export async function saveCardDesign(actor: Actor, design: string, db: Db = getDb()): Promise<void> {
  if (!isCardDesign(design)) throw new InputError("Pick one of the three designs.");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      await assertIdCards(actor, tx);
      const old = await readDesign(tx);
      if (old === design) return;
      await tx.update(schoolProfiles).set({ idCardDesign: design });
      await auditAs(tx, actor, {
        action: "id_cards.design_changed",
        summary: `Changed the ID card design to ${design}`,
        recordType: "school",
        oldValue: { design: old },
        newValue: { design },
      });
    },
    db,
  );
}

// Live card for each pupil, issuing one (with a new QR) for a pupil who has none.
async function ensureCards(tx: TenantTx, actor: Actor, pupilIds: string[]) {
  const live = await tx.select({ pupilId: idCards.pupilId }).from(idCards).where(and(inArray(idCards.pupilId, pupilIds), isNull(idCards.cancelledAt)));
  const have = new Set(live.map((c) => c.pupilId));
  const missing = pupilIds.filter((id) => !have.has(id));
  if (missing.length) {
    await tx.insert(idCards).values(missing.map((pupilId) => ({ schoolId: actor.schoolId, pupilId, qrToken: newCardToken() })));
  }
}

// Called when someone presses Print or Print class: issues missing cards, logs the print, and
// returns the cards to draw on the print page.
export async function printCards(actor: Actor, input: { armId?: string; pupilIds?: string[] }, now = new Date(), db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      await assertIdCards(actor, tx);
      const chosen = await cardsFor(tx, input, false);
      if (chosen.length === 0) throw new InputError("No pupils at school in this class.");
      const ids = chosen.map((c) => c.pupilId);
      await ensureCards(tx, actor, ids);
      await tx
        .update(idCards)
        .set({ printCount: sql`${idCards.printCount} + 1`, lastPrintedAt: now, lastPrintedBy: actor.userId })
        .where(and(inArray(idCards.pupilId, ids), isNull(idCards.cancelledAt)));
      await auditAs(tx, actor, {
        action: "id_cards.printed",
        summary: chosen.length === 1 ? `Printed the ID card of ${chosen[0].name}` : `Printed ${chosen.length} ID cards (${chosen[0].className})`,
        recordType: chosen.length === 1 ? "pupil" : "class_arm",
        recordId: chosen.length === 1 ? chosen[0].pupilId : input.armId,
        newValue: { pupils: ids.length },
      });
      return ids;
    },
    db,
  );
}

// The print page: cards already issued, with their QR codes, in the school's design.
export async function getPrintCards(actor: Actor, input: { armId?: string; pupilIds?: string[] }, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      await assertIdCards(actor, tx);
      const school = await schoolInfo(tx);
      const design = await readDesign(tx);
      const cards = (await cardsFor(tx, input, true)).filter((c) => c.qrSvg);
      return { school, design, cards };
    },
    db,
  );
}

// Lost card: the old QR stops working at the gate and a new card is issued (printed next).
export async function reportCardLost(actor: Actor, pupilId: string, now = new Date(), db: Db = getDb()): Promise<void> {
  await withSchool(
    actor.schoolId,
    async (tx) => {
      await assertIdCards(actor, tx);
      const [old] = await tx
        .select({ id: idCards.id, first: pupils.firstName, last: pupils.lastName })
        .from(idCards)
        .innerJoin(pupils, eq(pupils.id, idCards.pupilId))
        .where(and(eq(idCards.pupilId, pupilId), isNull(idCards.cancelledAt)));
      if (!old) throw new InputError("This pupil has no card yet. Print one instead.");
      await tx.update(idCards).set({ cancelledAt: now }).where(eq(idCards.id, old.id));
      await tx.insert(idCards).values({ schoolId: actor.schoolId, pupilId, qrToken: newCardToken(), replacesId: old.id });
      await auditAs(tx, actor, {
        action: "id_cards.reported_lost",
        summary: `Cancelled the lost ID card of ${old.first} ${old.last} and issued a new one`,
        recordType: "pupil",
        recordId: pupilId,
        recordLabel: `${old.first} ${old.last}`,
      });
    },
    db,
  );
}

// The gate scanner: which pupil a "PUPIL:<token>" card belongs to. A cancelled card is refused.
export async function pupilForCardToken(tx: TenantTx, token: string): Promise<string> {
  const [card] = await tx
    .select({ pupilId: idCards.pupilId, cancelledAt: idCards.cancelledAt })
    .from(idCards)
    .where(eq(idCards.qrToken, token))
    .orderBy(desc(idCards.createdAt));
  if (!card || !card.pupilId) throw new InputError("This QR code is not a pupil ID card of this school.");
  if (card.cancelledAt) throw new InputError("This card was reported lost and no longer opens the gate.");
  return card.pupilId;
}
