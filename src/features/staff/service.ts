// Staff records (Figma A19.1 Staff list, A19.2 Add staff): everyone who works at the
// school, with or without a sign-in. Pay details are for payroll, a later sprint.
import { and, asc, eq, ilike, isNull, ne, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { groups, staff, userGroups, users, type StaffCategory, type StaffStatus } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { isValidPhone, normalizePhone } from "@/lib/phone";
import { STAFF_CATEGORIES, STAFF_STATUSES } from "./categories";

export type StaffInput = {
  fullName: string;
  category: string;
  position: string;
  phone: string;
  email: string;
  status: string;
  userId: string;
};

// One page of the staff list (50 people), with search by name, position or phone, so a school
// with thousands of staff opens quickly. `total` and `counts` are current staff (not "left").
export const STAFF_PAGE_SIZE = 50;

export async function listStaff(actor: Actor, filter: { category?: string; search?: string; page?: number } = {}, db: Db = getDb()) {
  assertCan(actor, "staff.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const byCategory = await tx
        .select({ category: staff.category, n: sql<number>`count(*)::int` })
        .from(staff)
        .where(ne(staff.status, "left"))
        .groupBy(staff.category);
      const counts = Object.fromEntries(STAFF_CATEGORIES.map((c) => [c.key, byCategory.find((r) => r.category === c.key)?.n ?? 0]));
      const total = byCategory.reduce((sum, r) => sum + r.n, 0);

      const conditions = [];
      if (filter.category) conditions.push(eq(staff.category, filter.category as StaffCategory));
      const search = filter.search?.trim();
      if (search) conditions.push(or(ilike(staff.fullName, `%${search}%`), ilike(staff.position, `%${search}%`), ilike(staff.phone, `%${search}%`)));
      const where = conditions.length ? and(...conditions) : undefined;
      const [{ matching }] = await tx.select({ matching: sql<number>`count(*)::int` }).from(staff).where(where);
      const pageCount = Math.max(1, Math.ceil(matching / STAFF_PAGE_SIZE));
      const page = Math.max(1, Math.min(filter.page ?? 1, pageCount));

      const rows = await tx
        .select({ staff, userStatus: users.status })
        .from(staff)
        .leftJoin(users, eq(users.id, staff.userId))
        .where(where)
        .orderBy(asc(staff.fullName), asc(staff.id))
        .limit(STAFF_PAGE_SIZE)
        .offset((page - 1) * STAFF_PAGE_SIZE);
      return {
        rows: rows.map((r) => ({ ...r.staff, hasSignIn: r.userStatus !== null && r.userStatus !== "disabled" })),
        total,
        counts: counts as Record<StaffCategory, number>,
        matching,
        page,
        pageCount,
      };
    },
    db,
  );
}

export async function getStaff(actor: Actor, staffId: string, db: Db = getDb()) {
  assertCan(actor, "staff.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx.select().from(staff).where(eq(staff.id, staffId));
      return row ?? null;
    },
    db,
  );
}

// Sign-in accounts not yet linked to another staff record (for the "Sign-in account" choice).
// Accounts that are only in the Parent group are left out: a large school has thousands of
// them, and a parent who also works at the school is in a staff group as well.
export async function linkableUsers(actor: Actor, currentStaffId: string | null, db: Db = getDb()) {
  assertCan(actor, "staff.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const parentOnly = tx
        .select({ userId: userGroups.userId })
        .from(userGroups)
        .innerJoin(groups, eq(groups.id, userGroups.groupId))
        .groupBy(userGroups.userId)
        .having(sql`bool_and(${groups.key} = 'parent')`)
        .as("parent_only");
      const rows = await tx
        .select({ id: users.id, fullName: users.fullName, email: users.email })
        .from(users)
        .leftJoin(staff, eq(staff.userId, users.id))
        .leftJoin(parentOnly, eq(parentOnly.userId, users.id))
        .where(
          and(
            currentStaffId ? or(isNull(staff.id), eq(staff.id, currentStaffId)) : isNull(staff.id),
            or(
              isNull(parentOnly.userId),
              currentStaffId ? eq(staff.id, currentStaffId) : undefined,
            ),
          ),
        )
        .orderBy(asc(users.fullName));
      return rows;
    },
    db,
  );
}

function clean(input: StaffInput) {
  const fullName = input.fullName.trim();
  if (!fullName) throw new InputError("Enter the person's full name.");
  if (!STAFF_CATEGORIES.some((c) => c.key === input.category)) throw new InputError("Choose a category.");
  if (!STAFF_STATUSES.some((s) => s.key === input.status)) throw new InputError("Choose a status.");
  const phone = input.phone.trim() ? normalizePhone(input.phone) : "";
  if (phone && !isValidPhone(phone)) throw new InputError("Enter a valid phone number, or leave it empty.");
  const email = input.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError("Enter a valid email, or leave it empty.");
  return {
    fullName,
    category: input.category as StaffCategory,
    position: input.position.trim(),
    phone,
    email,
    status: input.status as StaffStatus,
    userId: input.userId || null,
  };
}

async function checkUser(tx: Parameters<Parameters<typeof withSchool>[1]>[0], userId: string | null, staffId: string | null) {
  if (!userId) return;
  // RLS: another school's user id finds nothing.
  const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId));
  if (!user) throw new InputError("That sign-in account no longer exists.");
  const [linked] = await tx
    .select({ id: staff.id })
    .from(staff)
    .where(staffId ? and(eq(staff.userId, userId), ne(staff.id, staffId)) : eq(staff.userId, userId));
  if (linked) throw new InputError("That sign-in account already belongs to another staff record.");
}

export async function createStaff(actor: Actor, input: StaffInput, db: Db = getDb()): Promise<{ id: string }> {
  assertCan(actor, "staff.manage");
  const values = clean(input);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      await checkUser(tx, values.userId, null);
      const [created] = await tx.insert(staff).values({ schoolId: actor.schoolId, ...values }).returning({ id: staff.id });
      await auditAs(tx, actor, {
        action: "staff.created",
        summary: `Added staff member ${values.fullName}`,
        recordType: "staff",
        recordId: created.id,
        recordLabel: values.fullName,
        newValue: values,
      });
      return created;
    },
    db,
  );
}

export async function updateStaff(actor: Actor, staffId: string, input: StaffInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "staff.manage");
  const values = clean(input);
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [current] = await tx.select().from(staff).where(eq(staff.id, staffId));
      if (!current) throw new InputError("That staff record no longer exists.");
      await checkUser(tx, values.userId, staffId);
      const before: Record<string, unknown> = current;
      const oldValue: Record<string, unknown> = {};
      const newValue: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(values)) {
        if (before[key] !== value) {
          oldValue[key] = before[key];
          newValue[key] = value;
        }
      }
      if (Object.keys(newValue).length === 0) return;
      await tx.update(staff).set({ ...values, updatedAt: new Date() }).where(eq(staff.id, staffId));
      await auditAs(tx, actor, {
        action: "staff.updated",
        summary: `Changed staff member ${values.fullName}: ${Object.keys(newValue).join(", ")}`,
        recordType: "staff",
        recordId: staffId,
        recordLabel: values.fullName,
        oldValue,
        newValue,
      });
    },
    db,
  );
}
