// Schools on the platform (plan S19, Figma P01 to P01.8): the list, Add school, the school page,
// status, feature switches and resending the first Administrator's invitation.
//
// CROSS-SCHOOL ACCESS: platform console. The console lists every school, so the reads here use
// the owner connection (no row-level security). They read only what describes a school (name,
// web address, level, status, licence) and counts, never a school's records: "School records are
// hidden here. Only counts are shown." (P01.6). Every function takes the signed-in Owner, which
// only requireOwner() (session.ts) gives out; every change also calls assertOwnerRole (Support
// views only). Writes into a school's own tables go through withSchool, like any school change.
import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, ilike, inArray, max, ne, or, type SQL } from "drizzle-orm";
import { getDb, type Db, type DbOrTx } from "@/db/client";
import {
  platformOldAddresses,
  attendanceMarks,
  groups,
  onboardingFiles,
  platformAudit,
  platformLicences,
  pupils,
  schoolProfiles,
  schools,
  sessions,
  staff,
  userGroups,
  users,
  type PlatformLicence,
  type SchoolStatus,
} from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { OLD_ADDRESS_DAYS, RESERVED, SLUG } from "@/features/school-address/rules";
import { schoolAddressLabel, schoolOrigin } from "@/features/school-address/server";
import { recordAudit } from "@/features/audit/record";
import { createAccountLink, INVITATION_DAYS, sendInvitationEmail } from "@/features/auth/account-links";
import { isValidEmail, normaliseEmail, normaliseUsername, usernameProblem } from "@/features/auth/identifiers";
import { sendEmail } from "@/features/email/send";
import { featureColumns, featuresOf, FEATURES, type Features } from "@/features/school-features/rules";
import { detectLogoType, LOGO_MAX_BYTES } from "@/features/setup/profile";
import { freeUsername } from "@/features/users/usernames";
import { parseDate, todayIso } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { imageSize } from "@/lib/image-size";
import { InputError } from "@/lib/input-error";
import { isValidPhone, normalizePhone } from "@/lib/phone";
import { assertOwnerRole, type Owner } from "./accounts";
import { recordPlatformAudit } from "./audit";
import type { PupilFileCheck } from "./onboarding-file";
import { nextStaffNumber } from "@/features/staff/staff-number";

// ---------------------------------------------------------------- list (P01)

export type SchoolRow = {
  id: string;
  name: string;
  slug: string;
  status: SchoolStatus;
  createdAt: Date;
  pupils: number;
  // Administrators who have set a password.
  activeAdmins: number;
};

export type SchoolFilter = { status?: SchoolStatus; q?: string };

// P01: every school (or those matching the filter and search), with its counts. Grouped counts,
// not one query per school.
export async function listSchools(_owner: Owner, filter: SchoolFilter = {}, db: Db = getDb()): Promise<SchoolRow[]> {
  const where: SQL[] = [];
  if (filter.status) where.push(eq(schools.status, filter.status));
  const q = filter.q?.trim();
  if (q) where.push(or(ilike(schools.name, `%${q}%`), ilike(schools.slug, `%${q}%`))!);
  // CROSS-SCHOOL ACCESS: platform console (school list).
  const rows = await db
    .select({ id: schools.id, name: schools.name, slug: schools.slug, status: schools.status, createdAt: schools.createdAt })
    .from(schools)
    .where(where.length ? and(...where) : undefined)
    .orderBy(asc(schools.name));
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  // CROSS-SCHOOL ACCESS: platform console (a count per school, no pupil details).
  const pupilCounts = await db
    .select({ schoolId: pupils.schoolId, n: count() })
    .from(pupils)
    .where(and(eq(pupils.status, "active"), inArray(pupils.schoolId, ids)))
    .groupBy(pupils.schoolId);
  // CROSS-SCHOOL ACCESS: platform console (a count per school, no user details).
  const adminCounts = await db
    .select({ schoolId: users.schoolId, n: count() })
    .from(users)
    .innerJoin(userGroups, eq(userGroups.userId, users.id))
    .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "administrator")))
    .where(and(eq(users.status, "active"), inArray(users.schoolId, ids)))
    .groupBy(users.schoolId);
  const pupilsOf = new Map(pupilCounts.map((r) => [r.schoolId, Number(r.n)]));
  const adminsOf = new Map(adminCounts.map((r) => [r.schoolId, Number(r.n)]));
  return rows.map((r) => ({ ...r, pupils: pupilsOf.get(r.id) ?? 0, activeAdmins: adminsOf.get(r.id) ?? 0 }));
}

// Counts for the P01 stat cards (always over every school, whatever the filter).
export function schoolTotals(rows: SchoolRow[]) {
  return {
    active: rows.filter((r) => r.status === "active" || r.status === "grace").length,
    onboarding: rows.filter((r) => r.status === "onboarding").length,
    suspended: rows.filter((r) => r.status === "suspended").length,
    pupils: rows.reduce((sum, r) => sum + r.pupils, 0),
  };
}

// ---------------------------------------------------------------- school page (P01.6)

export type SchoolDetail = {
  id: string;
  name: string;
  slug: string;
  status: SchoolStatus;
  graceEndsOn: string | null;
  statusReason: string;
  createdAt: Date;
  idPrefix: string;
  level: string;
  town: string;
  phone: string;
  features: Features;
  licence: PlatformLicence | null;
  counts: { pupils: number; staff: number; staffInvited: number; parents: number; parentsInvited: number };
  lastActivity: { at: Date; what: string } | null;
  admins: { id: string; fullName: string; email: string; status: string; lastSignInAt: Date | null }[];
  activity: { id: string; ownerName: string; summary: string; createdAt: Date }[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getSchool(_owner: Owner, schoolId: string, db: Db = getDb()): Promise<SchoolDetail | null> {
  if (!UUID.test(schoolId)) return null;
  // CROSS-SCHOOL ACCESS: platform console (one school's own row and how it describes itself).
  const [row] = await db
    .select({ school: schools, idPrefix: schoolProfiles.shortName, level: schoolProfiles.schoolType, town: schoolProfiles.address, phone: schoolProfiles.phone })
    .from(schools)
    .leftJoin(schoolProfiles, eq(schoolProfiles.schoolId, schools.id))
    .where(eq(schools.id, schoolId));
  if (!row) return null;
  const s = row.school;

  // CROSS-SCHOOL ACCESS: platform console (counts only).
  const [pupilCount] = await db.select({ n: count() }).from(pupils).where(and(eq(pupils.schoolId, schoolId), eq(pupils.status, "active")));
  // CROSS-SCHOOL ACCESS: platform console (accounts per group and status, counted).
  const memberships = await db
    .select({ userId: users.id, status: users.status, group: groups.key })
    .from(users)
    .innerJoin(userGroups, eq(userGroups.userId, users.id))
    .innerJoin(groups, eq(groups.id, userGroups.groupId))
    .where(and(eq(users.schoolId, schoolId), ne(users.status, "disabled")));
  const staffAccounts = new Map<string, string>();
  const parentAccounts = new Map<string, string>();
  for (const m of memberships) (m.group === "parent" ? parentAccounts : staffAccounts).set(m.userId, m.status);
  const invited = (accounts: Map<string, string>) => [...accounts.values()].filter((v) => v === "invited").length;

  // CROSS-SCHOOL ACCESS: platform console (when the school last used Edupilot, no details).
  const [lastSeen] = await db.select({ at: max(sessions.lastSeenAt) }).from(sessions).where(eq(sessions.schoolId, schoolId));
  // CROSS-SCHOOL ACCESS: platform console (the time of the latest gate scan, no pupil).
  const [lastScan] = await db.select({ at: max(attendanceMarks.arrivedAt) }).from(attendanceMarks).where(eq(attendanceMarks.schoolId, schoolId));
  const candidates = [
    lastSeen?.at ? { at: new Date(lastSeen.at), what: "Signed in" } : null,
    lastScan?.at ? { at: new Date(lastScan.at), what: "Gate scan" } : null,
  ].filter((c): c is { at: Date; what: string } => c !== null);
  const lastActivity = candidates.sort((a, b) => b.at.getTime() - a.at.getTime())[0] ?? null;

  // CROSS-SCHOOL ACCESS: platform console (the school's Administrators: name, email, status).
  const admins = await db
    .select({ id: users.id, fullName: users.fullName, email: users.email, status: users.status, lastSignInAt: users.lastSignInAt })
    .from(users)
    .innerJoin(userGroups, eq(userGroups.userId, users.id))
    .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "administrator")))
    .where(eq(users.schoolId, schoolId))
    .orderBy(asc(users.fullName));
  const [licence] = await db.select().from(platformLicences).where(eq(platformLicences.schoolId, schoolId));
  const activity = await db
    .select({ id: platformAudit.id, ownerName: platformAudit.ownerName, summary: platformAudit.summary, createdAt: platformAudit.createdAt })
    .from(platformAudit)
    .where(eq(platformAudit.schoolId, schoolId))
    .orderBy(desc(platformAudit.createdAt))
    .limit(20);

  return {
    id: s.id,
    name: s.name,
    slug: s.slug,
    status: s.status,
    graceEndsOn: s.graceEndsOn,
    statusReason: s.statusReason,
    createdAt: s.createdAt,
    idPrefix: row.idPrefix ?? "",
    level: row.level ?? "",
    town: row.town ?? "",
    phone: row.phone ?? "",
    features: featuresOf(s),
    licence: licence ?? null,
    counts: {
      pupils: Number(pupilCount?.n ?? 0),
      staff: staffAccounts.size,
      staffInvited: invited(staffAccounts),
      parents: parentAccounts.size,
      parentsInvited: invited(parentAccounts),
    },
    lastActivity,
    admins,
    activity,
  };
}

// ---------------------------------------------------------------- Add school rules (P01.1 to P01.5)

// The school's web address. Lower-case letters, numbers and hyphens; it is also the public
// application form's address (/apply/<slug>).

export function slugProblem(slug: string): string | null {
  if (!SLUG.test(slug)) return "Use 3 to 40 lower-case letters, numbers or hyphens, starting and ending with a letter or number.";
  if (RESERVED.has(slug)) return "That web address is kept for Edupilot. Choose another.";
  return null;
}

// Suggests a web address from the school's name: "Greenfield Academy" → "greenfield-academy".
export function slugFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

// The "Level" choices (saved as the school's type in School profile, which the Administrator can change).
export const LEVELS = ["Nursery", "Primary", "Secondary", "Nursery and primary", "Primary and secondary", "Nursery, primary and secondary"];

export const LICENCE_KINDS = [
  { key: "one_time", label: "One-time, year one included" },
  { key: "annual", label: "Annual" },
] as const;
export type LicenceKind = (typeof LICENCE_KINDS)[number]["key"];

const tidy = (text: string) => text.trim().replace(/\s+/g, " ");

// Step 1. School.
export type SchoolStepInput = { name: string; idPrefix: string; slug: string; level: string; pupilsExpected: string; town: string; phone: string };
export type SchoolStep = { name: string; idPrefix: string; slug: string; level: string; pupilsExpected: number; town: string; phone: string };

export function checkSchoolStep(input: SchoolStepInput): SchoolStep {
  const name = tidy(input.name);
  if (name.length < 3) throw new InputError("Enter the school's full name.");
  const idPrefix = input.idPrefix.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(idPrefix)) throw new InputError("The School ID prefix is 2 to 6 letters or numbers, e.g. GFA.");
  const slug = input.slug.trim().toLowerCase();
  const problem = slugProblem(slug);
  if (problem) throw new InputError(problem);
  if (!LEVELS.includes(input.level)) throw new InputError("Choose the school's level.");
  const pupilsExpected = Number(input.pupilsExpected.replace(/[\s,]/g, "") || "0");
  if (!Number.isInteger(pupilsExpected) || pupilsExpected < 0 || pupilsExpected > 50_000) throw new InputError("Pupils expected is a whole number.");
  const phone = input.phone.trim() ? normalizePhone(input.phone) : "";
  if (phone && !isValidPhone(phone)) throw new InputError("Enter the school's phone number, e.g. 0801 000 0000.");
  return { name, idPrefix, slug, level: input.level, pupilsExpected, town: tidy(input.town), phone };
}

// The web address must also be free; this needs the database.
export async function assertSlugFree(slug: string, db: DbOrTx = getDb()): Promise<void> {
  // CROSS-SCHOOL ACCESS: platform console (is the web address free?).
  const [taken] = await db.select({ id: schools.id }).from(schools).where(eq(schools.slug, slug)).limit(1);
  if (taken) throw new InputError("Another school already uses this web address. Choose another.");
  // S26: an address a school had until recently still forwards to it, so it is not free yet.
  const [held] = await db.select({ until: platformOldAddresses.forwardsUntil }).from(platformOldAddresses).where(eq(platformOldAddresses.slug, slug));
  if (held && held.until > new Date()) throw new InputError("This web address still forwards to another school until " + formatDay(held.until.toISOString().slice(0, 10)) + ". Choose another.");
}

// Step 2. Licence. Amounts are typed by the owner; none are fixed in the code (plan section 6).
export type LicenceStepInput = { kind: string; yearOneEndsOn: string; licenceFee: string; maintenanceFee: string };
export type LicenceStep = { kind: LicenceKind; yearOneEndsOn: string; licenceFee: number; maintenanceFee: number };

const naira = (text: string) => Number(text.replace(/[₦\s,]/g, "") || "0");

export function checkLicenceStep(input: LicenceStepInput, today = todayIso()): LicenceStep {
  const kind = LICENCE_KINDS.find((k) => k.key === input.kind)?.key;
  if (!kind) throw new InputError("Choose the kind of licence.");
  const yearOneEndsOn = parseDate(input.yearOneEndsOn);
  if (!yearOneEndsOn) throw new InputError("Enter the date year one ends.");
  if (yearOneEndsOn <= today) throw new InputError("Year one must end after today.");
  const licenceFee = naira(input.licenceFee);
  const maintenanceFee = naira(input.maintenanceFee);
  if (![licenceFee, maintenanceFee].every((n) => Number.isInteger(n) && n >= 0)) throw new InputError("Enter the fees in whole naira, e.g. 650000.");
  return { kind, yearOneEndsOn, licenceFee, maintenanceFee };
}

// Step 3. Administrator.
export type AdminStepInput = { firstName: string; lastName: string; email: string; phone: string; username: string };
export type AdminStep = { firstName: string; lastName: string; email: string; phone: string; username: string };

export function checkAdminStep(input: AdminStepInput): AdminStep {
  const firstName = tidy(input.firstName);
  const lastName = tidy(input.lastName);
  if (!firstName || !lastName) throw new InputError("Enter the Administrator's first and last name.");
  const email = normaliseEmail(input.email);
  if (!isValidEmail(email)) throw new InputError("Enter a valid email address for the Administrator.");
  const phone = input.phone.trim() ? normalizePhone(input.phone) : "";
  if (phone && !isValidPhone(phone)) throw new InputError("Enter the Administrator's phone number, e.g. 0802 000 0000.");
  const username = input.username.trim() ? normaliseUsername(input.username) : "";
  const problem = username ? usernameProblem(username) : null;
  if (problem) throw new InputError(problem);
  return { firstName, lastName, email, phone, username };
}

export type Logo = { bytes: Buffer; type: string };

// The school logo from step 1: PNG or JPG, at least 300 × 300 px (Figma P01.1), 2 MB at most.
export function checkLogo(bytes: Buffer): Logo {
  if (bytes.length > LOGO_MAX_BYTES) throw new InputError("The logo must be 2 MB or smaller.");
  const type = detectLogoType(bytes);
  if (type !== "image/png" && type !== "image/jpeg") throw new InputError("The logo must be a PNG or JPG image.");
  const size = imageSize(bytes);
  if (!size || size.width < 300 || size.height < 300) throw new InputError("The logo must be at least 300 × 300 pixels.");
  return { bytes, type };
}

// ---------------------------------------------------------------- Add school (create)

export type NewSchool = {
  school: SchoolStep;
  // Null for a school added by Import schools (P01.9): its licence is added later (S24).
  licence: LicenceStep | null;
  admin: AdminStep;
  logo?: Logo | null;
  pupilFile?: { fileName: string; check: PupilFileCheck } | null;
};
export type AddedSchool = { schoolId: string; adminUserId: string; username: string; inviteToken: string };

// "Review and create" (P01.5). Nothing is written before this. One transaction: the school (the
// database trigger edupilot_seed_school gives it its standard groups, profile and grading), its
// licence, the checked pupil file, the platform audit rows, then inside withSchool its profile
// details and logo, its first Administrator (account, Administrator group, staff record) and a
// 30-day invitation link. The invitation email goes after the commit; the link is also returned
// so the owner can pass it on if email is not set up yet.
export async function addSchool(owner: Owner, input: NewSchool, db: Db = getDb(), now = new Date()): Promise<AddedSchool> {
  assertOwnerRole(owner);
  const { school: s, licence, admin, logo, pupilFile } = input;
  const adminName = `${admin.firstName} ${admin.lastName}`;

  const added = await db.transaction(async (tx) => {
    await assertSlugFree(s.slug, tx);
    const [school] = await tx.insert(schools).values({ name: s.name, slug: s.slug, status: "onboarding" }).returning({ id: schools.id });
    const adminUserId = randomUUID();

    // Owner-only writes first: withSchool below switches this transaction to the school's role.
    if (licence) {
      await tx.insert(platformLicences).values({
        schoolId: school.id,
        kind: licence.kind,
        startsOn: now.toISOString().slice(0, 10),
        yearOneEndsOn: licence.yearOneEndsOn,
        renewsOn: licence.yearOneEndsOn,
        licenceFee: licence.licenceFee,
        maintenanceFee: licence.maintenanceFee,
        pupilsExpected: s.pupilsExpected,
      });
    }
    if (pupilFile) {
      // The school's role may only read this table; the console writes it once, here.
      await tx.insert(onboardingFiles).values({
        schoolId: school.id,
        fileName: pupilFile.fileName,
        csv: pupilFile.check.csv,
        rowsReady: pupilFile.check.rowsReady,
        rowsToFix: pupilFile.check.rowsToFix,
      });
    }
    await recordPlatformAudit(tx, {
      owner,
      action: "school.added",
      summary: `Added ${s.name}`,
      school: { id: school.id, name: s.name },
      newValue: { ...s, status: "onboarding", licence, pupilFile: pupilFile ? { name: pupilFile.fileName, rowsReady: pupilFile.check.rowsReady } : null },
    });
    await recordPlatformAudit(tx, {
      owner,
      action: "school.admin_invited",
      summary: `Invited ${admin.email} as the first Administrator (works for ${INVITATION_DAYS} days)`,
      school: { id: school.id, name: s.name },
      newValue: { fullName: adminName, email: admin.email },
    });

    const { username, inviteToken } = await withSchool(
      school.id,
      async (stx) => {
        await stx
          .update(schoolProfiles)
          .set({
            shortName: s.idPrefix,
            schoolType: s.level,
            address: s.town,
            phone: s.phone,
            ...(logo ? { logo: logo.bytes, logoType: logo.type, logoUpdatedAt: now } : {}),
            updatedAt: now,
          })
          .where(eq(schoolProfiles.schoolId, school.id));

        let username = admin.username;
        if (username) {
          const [taken] = await stx.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
          if (taken) throw new InputError("That username is taken. Choose another.");
        } else {
          username = await freeUsername(stx, admin.email);
        }
        await stx.insert(users).values({ id: adminUserId, schoolId: school.id, email: admin.email, username, fullName: adminName, status: "invited" });
        const [adminGroup] = await stx.select({ id: groups.id }).from(groups).where(eq(groups.key, "administrator"));
        if (!adminGroup) throw new Error("The new school has no Administrator group: is the edupilot_seed_school trigger in place?");
        await stx.insert(userGroups).values({ schoolId: school.id, userId: adminUserId, groupId: adminGroup.id });
        // The Administrator is staff too: their phone is kept on the staff record.
        await stx.insert(staff).values({
          schoolId: school.id,
          staffNumber: await nextStaffNumber(stx),
          fullName: adminName,
          category: "administration",
          position: "Administrator",
          phone: admin.phone,
          email: admin.email,
          userId: adminUserId,
        });
        const actorName = `${owner.fullName} (Platform Console)`;
        await recordAudit(stx, {
          schoolId: school.id,
          actorUserId: null,
          actorName,
          action: "user.admin_created",
          summary: "Made the school's first Administrator from the Platform Console",
          recordType: "user",
          recordId: adminUserId,
          recordLabel: adminName,
          newValue: { email: admin.email, username, groups: ["administrator"] },
          source: "Platform Console",
        });
        const inviteToken = await createAccountLink(stx, { schoolId: school.id, userId: adminUserId, kind: "invitation", createdBy: null }, now);
        await recordAudit(stx, {
          schoolId: school.id,
          actorUserId: null,
          actorName,
          action: "auth.invitation_sent",
          summary: `Sent an invitation to ${admin.email} (works for ${INVITATION_DAYS} days)`,
          recordType: "user",
          recordId: adminUserId,
          recordLabel: adminName,
          source: "Platform Console",
        });
        return { username, inviteToken };
      },
      tx,
    );
    return { schoolId: school.id, adminUserId, username, inviteToken };
  });

  // After the commit, so a failed email never undoes the school. The link is shown on screen too.
  await sendInvitationEmail({ email: admin.email, fullName: adminName, username: added.username, schoolName: s.name, schoolSlug: s.slug }, added.inviteToken);
  return added;
}

// ---------------------------------------------------------------- resend invitation (P01.6)

// Sends a new invitation to the school's Administrator who has not set a password yet. The new
// link replaces the old one (createAccountLink cancels it), as on the school's own Users page.
export async function resendAdminInvitation(owner: Owner, schoolId: string, db: Db = getDb(), now = new Date()): Promise<{ email: string; token: string; slug: string }> {
  assertOwnerRole(owner);
  if (!UUID.test(schoolId)) throw new InputError("That school was not found.");
  const result = await db.transaction(async (tx) => {
    // CROSS-SCHOOL ACCESS: platform console (the school's name and status).
    const [school] = await tx.select({ id: schools.id, name: schools.name, slug: schools.slug, status: schools.status }).from(schools).where(eq(schools.id, schoolId));
    if (!school) throw new InputError("That school was not found.");
    if (school.status === "suspended") throw new InputError("The school is suspended. Change its status first.");
    // CROSS-SCHOOL ACCESS: platform console (an Administrator still waiting for the invitation).
    const [admin] = await tx
      .select({ id: users.id, fullName: users.fullName, email: users.email, username: users.username })
      .from(users)
      .innerJoin(userGroups, eq(userGroups.userId, users.id))
      .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "administrator")))
      .where(and(eq(users.schoolId, schoolId), eq(users.status, "invited")))
      .orderBy(asc(users.createdAt))
      .limit(1);
    if (!admin) throw new InputError("Every Administrator at this school has already set a password.");
    await recordPlatformAudit(tx, {
      owner,
      action: "school.admin_invited",
      summary: `Sent a new invitation to ${admin.email} (works for ${INVITATION_DAYS} days)`,
      school: { id: school.id, name: school.name },
    });
    const token = await withSchool(
      school.id,
      async (stx) => {
        const token = await createAccountLink(stx, { schoolId: school.id, userId: admin.id, kind: "invitation", createdBy: null }, now);
        await recordAudit(stx, {
          schoolId: school.id,
          actorUserId: null,
          actorName: `${owner.fullName} (Platform Console)`,
          action: "auth.invitation_sent",
          summary: `Sent a new invitation to ${admin.email} (works for ${INVITATION_DAYS} days)`,
          recordType: "user",
          recordId: admin.id,
          recordLabel: admin.fullName,
          source: "Platform Console",
        });
        return token;
      },
      tx,
    );
    return { admin, schoolName: school.name, slug: school.slug, token };
  });
  await sendInvitationEmail({ email: result.admin.email, fullName: result.admin.fullName, username: result.admin.username, schoolName: result.schoolName, schoolSlug: result.slug }, result.token);
  return { email: result.admin.email, token: result.token, slug: result.slug };
}

// ---------------------------------------------------------------- status (P01.7)

export type StatusChange = { status: string; graceEndsOn: string; reason: string };

export const STATUS_LABEL: Record<SchoolStatus, string> = { onboarding: "Onboarding", active: "Active", grace: "Grace period", suspended: "Suspended" };

const STATUS_EMAIL: Record<SchoolStatus, (graceEndsOn: string | null) => string> = {
  active: () => "Everyone at the school can sign in as normal.",
  onboarding: () => "You can sign in as soon as you have set your password from your invitation.",
  grace: (ends) => `Your Edupilot licence has lapsed. Everyone can still sign in until ${formatDay(ends)}. Please renew before then.`,
  suspended: () => "Staff and parents cannot sign in for now. The school's records are kept, and the gate keeps recording scans.",
};

// The owner changes a school's status. A reason is required (logged). The school's
// Administrators are emailed after the change is saved.
export async function setSchoolStatus(owner: Owner, schoolId: string, change: StatusChange, db: Db = getDb(), now = new Date()): Promise<SchoolStatus> {
  assertOwnerRole(owner);
  if (!UUID.test(schoolId)) throw new InputError("That school was not found.");
  if (change.status !== "active" && change.status !== "grace" && change.status !== "suspended") throw new InputError("Choose a status.");
  const wanted = change.status;
  const reason = tidy(change.reason);
  if (reason.length < 3) throw new InputError("Enter the reason for the change. It is kept in the platform audit.");
  let graceEndsOn: string | null = null;
  if (wanted === "grace") {
    graceEndsOn = parseDate(change.graceEndsOn);
    if (!graceEndsOn) throw new InputError("Enter the date the grace period ends.");
    if (graceEndsOn <= now.toISOString().slice(0, 10)) throw new InputError("The grace period must end after today.");
  }

  const saved = await db.transaction(async (tx) => {
    // CROSS-SCHOOL ACCESS: platform console (one school's status).
    const [school] = await tx
      .select({ id: schools.id, name: schools.name, status: schools.status, graceEndsOn: schools.graceEndsOn })
      .from(schools)
      .where(eq(schools.id, schoolId))
      .for("update");
    if (!school) throw new InputError("That school was not found.");
    // "Active" for a school whose Administrator never signed in means back to onboarding.
    // CROSS-SCHOOL ACCESS: platform console (does anyone at this school have a password?).
    const [someoneIn] =
      wanted === "active" ? await tx.select({ id: users.id }).from(users).where(and(eq(users.schoolId, schoolId), eq(users.status, "active"))).limit(1) : [];
    const next: SchoolStatus = wanted === "active" && !someoneIn ? "onboarding" : wanted;
    if (school.status === next && school.graceEndsOn === graceEndsOn) throw new InputError("The school already has this status.");
    await tx.update(schools).set({ status: next, graceEndsOn, statusReason: reason }).where(eq(schools.id, schoolId));
    await recordPlatformAudit(tx, {
      owner,
      action: "school.status_changed",
      summary: `${school.name}: ${STATUS_LABEL[school.status]} → ${STATUS_LABEL[next]}. Reason: ${reason}`,
      school: { id: school.id, name: school.name },
      oldValue: { status: school.status, graceEndsOn: school.graceEndsOn },
      newValue: { status: next, graceEndsOn, reason },
    });
    // CROSS-SCHOOL ACCESS: platform console (the school's Administrators' emails, to tell them).
    const admins = await tx
      .select({ email: users.email })
      .from(users)
      .innerJoin(userGroups, eq(userGroups.userId, users.id))
      .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "administrator")))
      .where(and(eq(users.schoolId, schoolId), ne(users.status, "disabled")));
    return { next, name: school.name, admins: admins.map((a) => a.email) };
  });

  const body = STATUS_EMAIL[saved.next](graceEndsOn);
  const subject = `${saved.name}: Edupilot status is now ${STATUS_LABEL[saved.next]}`;
  for (const to of saved.admins) {
    await sendEmail({
      to,
      subject,
      text: `${body}\n\nReason: ${reason}\n\nEdupilot`,
      html: `<p>${escapeHtml(body)}</p><p>Reason: ${escapeHtml(reason)}</p><p>Edupilot</p>`,
    });
  }
  return saved.next;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ---------------------------------------------------------------- web address (S26)

// The Owner changes a school's web address. The old one forwards to the new one for 90 days
// (no other school can take it meanwhile); the school's Administrators are emailed.
export async function changeSchoolAddress(owner: Owner, schoolId: string, rawSlug: string, db: Db = getDb(), now = new Date()): Promise<string> {
  assertOwnerRole(owner);
  if (!UUID.test(schoolId)) throw new InputError("That school was not found.");
  const slug = rawSlug.trim().toLowerCase();
  const problem = slugProblem(slug);
  if (problem) throw new InputError(problem);
  const forwardsUntil = new Date(now.getTime() + OLD_ADDRESS_DAYS * 24 * 60 * 60 * 1000);

  const saved = await db.transaction(async (tx) => {
    // CROSS-SCHOOL ACCESS: platform console (one school's address).
    const [school] = await tx.select({ id: schools.id, name: schools.name, slug: schools.slug }).from(schools).where(eq(schools.id, schoolId)).for("update");
    if (!school) throw new InputError("That school was not found.");
    if (school.slug === slug) throw new InputError("The school already has this web address.");
    // Taking back one of the school's own old addresses is allowed.
    await tx.delete(platformOldAddresses).where(and(eq(platformOldAddresses.slug, slug), eq(platformOldAddresses.schoolId, school.id)));
    await assertSlugFree(slug, tx);
    await tx
      .insert(platformOldAddresses)
      .values({ slug: school.slug, schoolId: school.id, changedAt: now, forwardsUntil })
      .onConflictDoUpdate({ target: platformOldAddresses.slug, set: { schoolId: school.id, changedAt: now, forwardsUntil } });
    await tx.update(schools).set({ slug }).where(eq(schools.id, school.id));
    await recordPlatformAudit(tx, {
      owner,
      action: "school.address_changed",
      summary: `${school.name}: web address ${school.slug} → ${slug} (the old one forwards for ${OLD_ADDRESS_DAYS} days)`,
      school: { id: school.id, name: school.name },
      oldValue: { slug: school.slug },
      newValue: { slug, forwardsUntil: forwardsUntil.toISOString() },
    });
    // CROSS-SCHOOL ACCESS: platform console (the school's Administrators' emails, to tell them).
    const admins = await tx
      .select({ email: users.email })
      .from(users)
      .innerJoin(userGroups, eq(userGroups.userId, users.id))
      .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "administrator")))
      .where(and(eq(users.schoolId, school.id), ne(users.status, "disabled")));
    return { name: school.name, oldSlug: school.slug, admins: [...new Set(admins.map((a) => a.email))] };
  });

  const lines = [
    `${saved.name} has a new Edupilot address: ${schoolOrigin(slug)}`,
    `The old address (${schoolAddressLabel(saved.oldSlug)}) forwards to it until ${formatDay(forwardsUntil.toISOString().slice(0, 10))}. Please update printed letters, your website and saved links.`,
    "Edupilot",
  ];
  for (const to of saved.admins) {
    await sendEmail({ to, subject: `${saved.name}: new Edupilot address`, text: lines.join("\n\n"), html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("") });
  }
  return slug;
}

// ---------------------------------------------------------------- feature switches (P01.8)

// Saves the switches; returns how many changed. The school app reads them at each page.
export async function saveFeatures(owner: Owner, schoolId: string, features: Features, db: Db = getDb()): Promise<number> {
  assertOwnerRole(owner);
  if (!UUID.test(schoolId)) throw new InputError("That school was not found.");
  return db.transaction(async (tx) => {
    // CROSS-SCHOOL ACCESS: platform console (one school's feature switches).
    const [school] = await tx.select().from(schools).where(eq(schools.id, schoolId)).for("update");
    if (!school) throw new InputError("That school was not found.");
    const before = featuresOf(school);
    const changed = FEATURES.filter((f) => before[f.key] !== features[f.key]);
    if (changed.length === 0) return 0;
    await tx.update(schools).set(featureColumns(features)).where(eq(schools.id, schoolId));
    await recordPlatformAudit(tx, {
      owner,
      action: "school.features_changed",
      summary: `${school.name}: ${changed.map((f) => `${f.label} ${features[f.key] ? "on" : "off"}`).join(", ")}`,
      school: { id: school.id, name: school.name },
      oldValue: Object.fromEntries(changed.map((f) => [f.key, before[f.key]])),
      newValue: Object.fromEntries(changed.map((f) => [f.key, features[f.key]])),
    });
    return changed.length;
  });
}
