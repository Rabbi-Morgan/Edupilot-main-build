"use server";
// Server actions for staff records and teacher assignments. The services check the
// permission themselves (staff.manage, school.manage).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { ForbiddenError } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { assignSubject, removeSubjectAssignment, setClassTeacherArms } from "./assignments";
import { createStaff, updateStaff } from "./service";

export type StaffFormState = { error?: string; done?: boolean };

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function run(work: () => Promise<unknown>, path: string): Promise<StaffFormState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof InputError || error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  revalidatePath(path, "layout");
  return { done: true };
}

const fields = (form: FormData) => ({
  fullName: text(form, "fullName"),
  category: text(form, "category"),
  position: text(form, "position"),
  phone: text(form, "phone"),
  email: text(form, "email"),
  status: text(form, "status") || "active",
  userId: text(form, "userId"),
});

export async function saveStaffAction(_prev: StaffFormState, form: FormData): Promise<StaffFormState> {
  const actor = await requireActor();
  const staffId = text(form, "staffId");
  const result = await run(() => (staffId ? updateStaff(actor, staffId, fields(form)) : createStaff(actor, fields(form))), "/staff");
  if (result.done) redirect("/staff");
  return result;
}

export async function saveClassTeacherAction(_prev: StaffFormState, form: FormData): Promise<StaffFormState> {
  const actor = await requireActor();
  return run(() => setClassTeacherArms(actor, text(form, "staffId"), form.getAll("armId").map(String)), "/setup");
}

export async function assignSubjectAction(_prev: StaffFormState, form: FormData): Promise<StaffFormState> {
  const actor = await requireActor();
  return run(
    () => assignSubject(actor, { staffId: text(form, "staffId"), subjectId: text(form, "subjectId"), armIds: form.getAll("armId").map(String) }),
    "/setup",
  );
}

export async function removeAssignmentAction(assignmentId: string): Promise<StaffFormState> {
  const actor = await requireActor();
  return run(() => removeSubjectAssignment(actor, assignmentId), "/setup");
}
