// Staff records (Figma A19.1 Staff list, A19.2 Add staff): everyone who works at the
// school, with or without a sign-in. Pay details are for payroll, a later sprint.
import { and, asc, eq, isNull, ne, or } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { staff, users, type StaffCategory, type StaffStatus } from "@/db/schema";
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

export async function listStaff(actor: Actor, filter: { category?: string } = {}, db: Db = getDb()) {
  assertCan(actor, "staff.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({ staff, userStatus: users.status })
        .from(staff)
        .leftJoin(users, eq(users.id, staff.userId))
        .orderBy(asc(staff.fullName));
      const all = rows.map((r) => ({ ...r.staff, hasSignIn: r.userStatus !== null && r.userStatus !== "disabled" }));
      const counts = Object.fromEntries(STAFF_CATEGORIES.map((c) => [c.key, all.filter((s) => s.category === c.key && s.status !== "left").length]));
      const current = all.filter((s) => s.status !== "left");
      return {
        rows: filter.category ? all.filter((s) => s.category === filter.category) : all,
        total: current.length,
        counts: counts as Record<StaffCategory, number>,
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
export async function linkableUsers(actor: Actor, currentStaffId: string | null, db: Db = getDb()) {
  assertCan(actor, "staff.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({ id: users.id, fullName: users.fullName, email: users.email })
        .from(users)
        .leftJoin(staff, eq(staff.userId, users.id))
        .where(currentStaffId ? or(isNull(staff.id), eq(staff.id, currentStaffId)) : isNull(staff.id))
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
