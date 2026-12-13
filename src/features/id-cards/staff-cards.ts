// S23 staff ID cards: the pupil card designs (Figma A05.6) with "Staff", the position and the
// Staff ID (owner's choice; no staff card frame in Figma, DESIGN-GAPS). Cards live in id_cards
// with staff_id set. Needs staff.manage and the school's ID cards switch. The QR names the person
// at the gate; staff arrivals are not recorded.
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { idCards, staff } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, ForbiddenError, type Actor } from "@/features/permissions/actor";
import { qrSvg } from "@/features/pupils/families";
import { readFeatures } from "@/features/school-features/read";
import { InputError } from "@/lib/input-error";
import { cardStatus, initialsOfName, newCardToken, staffQrPayload, type CardStatus } from "./rules";
import { readDesign, schoolInfo } from "./service";

async function assertStaffCards(actor: Actor, tx: TenantTx) {
  assertCan(actor, "staff.manage");
  if (!(await readFeatures(tx)).idCards) throw new ForbiddenError("ID cards, turned off for this school");
}

export type StaffCard = {
  staffId: string;
  name: string;
  initials: string;
  // Printed where the pupil card shows the School ID and class.
  schoolId: string;
  className: string;
  photoUrl: string | null;
  status: CardStatus;
  qrSvg: string | null;
};

// Staff who have not left (or the given ones), with their live card.
async function staffCardsFor(tx: TenantTx, staffIds: string[] | null, withQr: boolean): Promise<StaffCard[]> {
  const rows = await tx
    .select({
      id: staff.id,
      name: staff.fullName,
      number: staff.staffNumber,
      position: staff.position,
      photoAt: staff.photoUpdatedAt,
      hasPhoto: sql<boolean>`${staff.photo} is not null`,
    })
    .from(staff)
    .where(and(ne(staff.status, "left"), staffIds ? inArray(staff.id, staffIds) : undefined))
    .orderBy(asc(staff.fullName));
  const ids = rows.map((r) => r.id);
  const live = ids.length
    ? await tx
        .select({ staffId: idCards.staffId, qrToken: idCards.qrToken, printCount: idCards.printCount, replacesId: idCards.replacesId })
        .from(idCards)
        .where(and(inArray(idCards.staffId, ids), isNull(idCards.cancelledAt)))
    : [];
  const byStaff = new Map(live.map((c) => [c.staffId, c]));
  return Promise.all(
    rows.map(async (r) => {
      const card = byStaff.get(r.id) ?? null;
      return {
        staffId: r.id,
        name: r.name,
        initials: initialsOfName(r.name),
        schoolId: r.number,
        className: r.position || "Staff",
        photoUrl: r.hasPhoto ? `/staff/${r.id}/photo?v=${r.photoAt?.getTime() ?? 0}` : null,
        status: cardStatus(card),
        qrSvg: withQr && card ? await qrSvg(staffQrPayload(card.qrToken)) : null,
      };
    }),
  );
}

export async function getStaffCardsPage(actor: Actor, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      await assertStaffCards(actor, tx);
      return { design: await readDesign(tx), cards: await staffCardsFor(tx, null, false) };
    },
    db,
  );
}

// "Print" (one) or "Print all": issues missing cards, counts the print, audits it.
export async function printStaffCards(actor: Actor, staffIds: string[] | null, now = new Date(), db: Db = getDb()): Promise<string[]> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      await assertStaffCards(actor, tx);
      const chosen = await staffCardsFor(tx, staffIds, false);
      if (chosen.length === 0) throw new InputError("No staff to print.");
      const ids = chosen.map((c) => c.staffId);
      const live = await tx.select({ staffId: idCards.staffId }).from(idCards).where(and(inArray(idCards.staffId, ids), isNull(idCards.cancelledAt)));
      const have = new Set(live.map((c) => c.staffId));
      const missing = ids.filter((id) => !have.has(id));
      if (missing.length) await tx.insert(idCards).values(missing.map((staffId) => ({ schoolId: actor.schoolId, staffId, qrToken: newCardToken() })));
      await tx
        .update(idCards)
        .set({ printCount: sql`${idCards.printCount} + 1`, lastPrintedAt: now, lastPrintedBy: actor.userId })
        .where(and(inArray(idCards.staffId, ids), isNull(idCards.cancelledAt)));
      await auditAs(tx, actor, {
        action: "id_cards.staff_printed",
        summary: chosen.length === 1 ? `Printed the staff ID card of ${chosen[0].name}` : `Printed ${chosen.length} staff ID cards`,
        recordType: "staff",
        recordId: chosen.length === 1 ? chosen[0].staffId : undefined,
        newValue: { staff: ids.length },
      });
      return ids;
    },
    db,
  );
}

export async function getPrintStaffCards(actor: Actor, staffIds: string[] | null, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      await assertStaffCards(actor, tx);
      const cards = (await staffCardsFor(tx, staffIds, true)).filter((c) => c.qrSvg);
      return { school: await schoolInfo(tx), design: await readDesign(tx), cards };
    },
    db,
  );
}

export async function reportStaffCardLost(actor: Actor, staffId: string, now = new Date(), db: Db = getDb()): Promise<void> {
  await withSchool(
    actor.schoolId,
    async (tx) => {
      await assertStaffCards(actor, tx);
      const [old] = await tx
        .select({ id: idCards.id, name: staff.fullName })
        .from(idCards)
        .innerJoin(staff, eq(staff.id, idCards.staffId))
        .where(and(eq(idCards.staffId, staffId), isNull(idCards.cancelledAt)));
      if (!old) throw new InputError("This staff member has no card yet. Print one instead.");
      await tx.update(idCards).set({ cancelledAt: now }).where(eq(idCards.id, old.id));
      await tx.insert(idCards).values({ schoolId: actor.schoolId, staffId, qrToken: newCardToken(), replacesId: old.id });
      await auditAs(tx, actor, {
        action: "id_cards.staff_reported_lost",
        summary: `Cancelled the lost staff ID card of ${old.name} and issued a new one`,
        recordType: "staff",
        recordId: staffId,
        recordLabel: old.name,
      });
    },
    db,
  );
}

// The gate scanner: whose "STAFF:<token>" card this is. A cancelled card is refused.
export async function staffForCardToken(tx: TenantTx, token: string): Promise<{ name: string; position: string }> {
  const [card] = await tx
    .select({ name: staff.fullName, position: staff.position, cancelledAt: idCards.cancelledAt })
    .from(idCards)
    .innerJoin(staff, eq(staff.id, idCards.staffId))
    .where(eq(idCards.qrToken, token))
    .orderBy(desc(idCards.createdAt));
  if (!card) throw new InputError("This QR code is not a staff ID card of this school.");
  if (card.cancelledAt) throw new InputError("This staff card was reported lost.");
  return { name: card.name, position: card.position };
}
