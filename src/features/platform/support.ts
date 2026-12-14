// S24 Support access, console side (Figma P03, phone P03.m). Support access is off for every
// school: the Owner or Support asks, the school's Administrator grants it in the school app
// (features/support-access/), and it ends by itself after the hours chosen. While a grant is
// open, the console shows one read-only page for its scope, and every view is recorded
// (support_views), which the school's Administrator can read.
//
// CROSS-SCHOOL ACCESS: platform console. Requests and view records are written on the owner
// connection (support_grants and support_views are tenant tables the school reads). The school's
// own records are read only inside withSchool, only for an open grant, only for its scope.
import { schoolOrigin } from "@/features/school-address/server";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import {
  attendanceMarks,
  classArms,
  classes,
  groups,
  invoiceLines,
  invoices,
  payments,
  pupils,
  schools,
  supportGrants,
  supportViews,
  userGroups,
  users,
  type SupportScope,
} from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { sendEmail } from "@/features/email/send";
import { armDisplayName } from "@/features/setup/arm-label";
import { escapeHtml } from "@/lib/html";
import { InputError } from "@/lib/input-error";
import type { Owner } from "./accounts";
import { recordPlatformAudit } from "./audit";
import { scopeLabel, SUPPORT_HOURS, SUPPORT_SCOPES, supportState } from "./support-rules";

export type SupportRequestInput = { schoolId: string; reason: string; scope: string; hours: string };

// "Send to Administrator". Owner and Support may both ask (it is Support's job); the school decides.
export async function requestSupport(owner: Owner, input: SupportRequestInput, now = new Date(), db: Db = getDb()) {
  const reason = input.reason.trim();
  if (!reason) throw new InputError("Say why you need access: the Administrator reads it.");
  if (!SUPPORT_SCOPES.some((s) => s.key === input.scope)) throw new InputError("Choose what you need to see.");
  const hours = Number(input.hours);
  if (!SUPPORT_HOURS.includes(hours)) throw new InputError("Choose how long you need.");
  const made = await db.transaction(async (tx) => {
    // CROSS-SCHOOL ACCESS: platform console (the school's name).
    const [school] = await tx.select({ id: schools.id, name: schools.name, slug: schools.slug }).from(schools).where(eq(schools.id, input.schoolId));
    if (!school) throw new InputError("Choose a school.");
    const [grant] = await tx
      .insert(supportGrants)
      .values({ schoolId: school.id, requestedBy: owner.id, requestedByName: owner.fullName, reason, scope: input.scope as SupportScope, hours, requestedAt: now })
      .returning();
    await recordPlatformAudit(tx, {
      owner,
      action: "support.requested",
      summary: `Asked ${school.name} for ${scopeLabel(grant.scope).toLowerCase()} for ${hours} h: ${reason}`,
      school,
      newValue: { scope: grant.scope, hours, reason },
    });
    // CROSS-SCHOOL ACCESS: platform console (the Administrators' emails, to ask them).
    const admins = await tx
      .select({ email: users.email })
      .from(users)
      .innerJoin(userGroups, eq(userGroups.userId, users.id))
      .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "administrator")))
      .where(and(eq(users.schoolId, school.id), eq(users.status, "active")));
    return { grant, school, admins: [...new Set(admins.map((a) => a.email))] };
  });
  const link = `${schoolOrigin(made.school.slug)}/access/support`;
  const text = [
    `${owner.fullName} from Edupilot support asks for ${scopeLabel(made.grant.scope).toLowerCase()} at ${made.school.name} for ${hours} hours.`,
    `Reason: ${reason}`,
    `Grant or decline it here: ${link}`,
    "Nothing is visible to Edupilot until you grant it, and access ends by itself.",
  ];
  for (const to of made.admins) {
    await sendEmail({ to, subject: "Edupilot support asks for access", text: text.join("\n"), html: text.map((l) => `<p>${escapeHtml(l)}</p>`).join("") });
  }
  return made.grant;
}

export async function listSupport(_owner: Owner, now = new Date(), db: Db = getDb()) {
  // CROSS-SCHOOL ACCESS: platform console (requests and their school's name).
  const rows = await db
    .select({ grant: supportGrants, school: schools.name })
    .from(supportGrants)
    .innerJoin(schools, eq(schools.id, supportGrants.schoolId))
    .orderBy(desc(supportGrants.requestedAt))
    .limit(100);
  return rows.map((r) => ({ ...r.grant, school: r.school, state: supportState(r.grant, now) }));
}

export async function listSchoolChoices(_owner: Owner, db: Db = getDb()) {
  // CROSS-SCHOOL ACCESS: platform console (school names for the request form).
  return db.select({ id: schools.id, name: schools.name }).from(schools).where(ne(schools.status, "suspended")).orderBy(asc(schools.name));
}

async function changeGrant(owner: Owner, grantId: string, kind: "cancel" | "end", now: Date, db: Db) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ grant: supportGrants, school: schools.name })
      .from(supportGrants)
      .innerJoin(schools, eq(schools.id, supportGrants.schoolId))
      .where(eq(supportGrants.id, grantId));
    if (!row) throw new InputError("That request no longer exists.");
    const state = supportState(row.grant, now);
    if (kind === "cancel") {
      if (state !== "requested") throw new InputError("Only a request still waiting can be cancelled.");
      await tx.update(supportGrants).set({ status: "cancelled", endedAt: now, endedByName: owner.fullName }).where(eq(supportGrants.id, grantId));
    } else {
      if (state !== "open") throw new InputError("This access has already ended.");
      await tx.update(supportGrants).set({ endedAt: now, endedByName: owner.fullName }).where(eq(supportGrants.id, grantId));
    }
    await recordPlatformAudit(tx, {
      owner,
      action: kind === "cancel" ? "support.cancelled" : "support.ended",
      summary: `${kind === "cancel" ? "Cancelled the request for" : "Ended"} ${scopeLabel(row.grant.scope).toLowerCase()} at ${row.school}`,
      school: { id: row.grant.schoolId, name: row.school },
    });
  });
}

export const cancelSupport = (owner: Owner, grantId: string, now = new Date(), db: Db = getDb()) => changeGrant(owner, grantId, "cancel", now, db);
export const endSupport = (owner: Owner, grantId: string, now = new Date(), db: Db = getDb()) => changeGrant(owner, grantId, "end", now, db);

export type SupportPage =
  | { scope: "pupils"; rows: { name: string; schoolId: string; className: string; status: string }[] }
  | { scope: "attendance"; day: string; rows: { className: string; marked: number; present: number; absent: number }[] }
  | { scope: "fees"; rows: { number: string; pupil: string; dueOn: string; total: number; paid: number }[] };

const ROWS = 300;

// The read-only page for an open grant. Refused once the grant has ended (on time, to the
// minute); every page opened is recorded before anything is shown.
export async function viewSupport(owner: Owner, grantId: string, now = new Date(), db: Db = getDb()) {
  const [row] = await db
    .select({ grant: supportGrants, school: schools.name })
    .from(supportGrants)
    .innerJoin(schools, eq(schools.id, supportGrants.schoolId))
    .where(eq(supportGrants.id, grantId));
  if (!row) throw new InputError("That request no longer exists.");
  const grant = row.grant;
  if (supportState(grant, now) !== "open") throw new InputError("This access is not open. The Administrator must grant it, and it ends by itself.");
  await db.insert(supportViews).values({ schoolId: grant.schoolId, grantId, ownerName: owner.fullName, page: scopeLabel(grant.scope), viewedAt: now });
  const day = now.toISOString().slice(0, 10);
  // Inside the school's own row-level security, like any school page.
  const page: SupportPage = await withSchool(
    grant.schoolId,
    async (tx): Promise<SupportPage> => {
      if (grant.scope === "pupils") {
        const rows = await tx
          .select({ first: pupils.firstName, last: pupils.lastName, schoolId: pupils.admissionNumber, status: pupils.status, className: classes.name, arm: classArms.name })
          .from(pupils)
          .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
          .leftJoin(classes, eq(classes.id, classArms.classId))
          .orderBy(asc(pupils.lastName), asc(pupils.firstName))
          .limit(ROWS);
        return {
          scope: "pupils",
          rows: rows.map((r) => ({ name: `${r.first} ${r.last}`, schoolId: r.schoolId, className: r.className && r.arm ? armDisplayName(r.className, r.arm) : "", status: r.status })),
        };
      }
      if (grant.scope === "attendance") {
        const rows = await tx
          .select({
            className: classes.name,
            arm: classArms.name,
            marked: sql<number>`count(${attendanceMarks.pupilId})::int`,
            present: sql<number>`(count(*) filter (where ${attendanceMarks.morning} or ${attendanceMarks.afternoon}))::int`,
          })
          .from(attendanceMarks)
          .innerJoin(classArms, eq(classArms.id, attendanceMarks.classArmId))
          .innerJoin(classes, eq(classes.id, classArms.classId))
          .where(eq(attendanceMarks.day, day))
          .groupBy(classes.name, classArms.name)
          .orderBy(asc(classes.name), asc(classArms.name));
        return { scope: "attendance", day, rows: rows.map((r) => ({ className: armDisplayName(r.className, r.arm), marked: r.marked, present: r.present, absent: r.marked - r.present })) };
      }
      const list = await tx
        .select({ id: invoices.id, number: invoices.number, dueOn: invoices.dueOn, first: pupils.firstName, last: pupils.lastName })
        .from(invoices)
        .innerJoin(pupils, eq(pupils.id, invoices.pupilId))
        .orderBy(desc(invoices.issuedOn))
        .limit(ROWS);
      const ids = list.map((i) => i.id);
      const totals = ids.length
        ? await tx.select({ id: invoiceLines.invoiceId, total: sql<number>`sum(${invoiceLines.amount})::int` }).from(invoiceLines).where(inArray(invoiceLines.invoiceId, ids)).groupBy(invoiceLines.invoiceId)
        : [];
      const paid = ids.length
        ? await tx
            .select({ id: payments.invoiceId, paid: sql<number>`coalesce(sum(${payments.confirmedAmount}), 0)::int` })
            .from(payments)
            .where(and(inArray(payments.invoiceId, ids), eq(payments.status, "confirmed")))
            .groupBy(payments.invoiceId)
        : [];
      const totalOf = new Map(totals.map((t) => [t.id, t.total]));
      const paidOf = new Map(paid.map((p) => [p.id, p.paid]));
      return { scope: "fees", rows: list.map((i) => ({ number: i.number, pupil: `${i.first} ${i.last}`, dueOn: i.dueOn, total: totalOf.get(i.id) ?? 0, paid: paidOf.get(i.id) ?? 0 })) };
    },
    db,
  );
  return { grant: { ...grant, school: row.school }, page };
}

// Figma P03 "Session log": every page opened under a grant, newest first.
export async function supportLog(_owner: Owner, db: Db = getDb()) {
  // CROSS-SCHOOL ACCESS: platform console (view records and the school's name).
  return db
    .select({ id: supportViews.id, school: schools.name, ownerName: supportViews.ownerName, page: supportViews.page, viewedAt: supportViews.viewedAt })
    .from(supportViews)
    .innerJoin(schools, eq(schools.id, supportViews.schoolId))
    .orderBy(desc(supportViews.viewedAt))
    .limit(200);
}

