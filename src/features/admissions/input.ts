// The application form's fields and their rules. The same rules apply to the registrar's
// form and to the public online form, so both produce the same kind of record.
import { eq } from "drizzle-orm";
import { classes } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { parseDate, todayIso } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { isValidPhone, normalizePhone } from "@/lib/phone";

export type ApplicationInput = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  classId: string;
  previousSchool: string;
  homeAddress: string;
  guardianName: string;
  guardianRelationship: string;
  guardianPhone: string;
  guardianEmail: string;
  startDate: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Checks and tidies the input, and looks up the class (in this school only: RLS).
export async function cleanApplication(tx: TenantTx, input: ApplicationInput) {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName) throw new InputError("Enter the child's first and last name.");
  if (firstName.length > 60 || lastName.length > 60) throw new InputError("Names should be under 60 letters.");
  const dateOfBirth = parseDate(input.dateOfBirth);
  if (!dateOfBirth) throw new InputError("Enter the child's date of birth.");
  if (dateOfBirth > todayIso()) throw new InputError("The date of birth cannot be in the future.");
  if (input.gender !== "female" && input.gender !== "male") throw new InputError("Choose the child's gender.");
  if (!input.classId) throw new InputError("Choose the class you are applying for.");
  const [cls] = await tx.select({ id: classes.id, name: classes.name }).from(classes).where(eq(classes.id, input.classId));
  if (!cls) throw new InputError("Choose the class you are applying for.");

  const guardianName = input.guardianName.trim();
  if (!guardianName) throw new InputError("Enter the parent or guardian's name.");
  const guardianPhone = normalizePhone(input.guardianPhone);
  if (!isValidPhone(guardianPhone)) throw new InputError("Enter a phone number we can call, e.g. 0803 555 0142.");
  const guardianEmail = input.guardianEmail.trim().toLowerCase();
  if (guardianEmail && !EMAIL.test(guardianEmail)) throw new InputError("Enter a valid email, or leave it empty.");
  const startDate = input.startDate.trim() ? parseDate(input.startDate) : null;
  if (input.startDate.trim() && !startDate) throw new InputError("Enter a valid start date, or leave it empty.");

  const short = (v: string, max = 200) => v.trim().slice(0, max);
  return {
    firstName,
    lastName,
    dateOfBirth,
    gender: input.gender as "female" | "male",
    classId: cls.id,
    className: cls.name,
    previousSchool: short(input.previousSchool),
    homeAddress: short(input.homeAddress, 300),
    guardianName: short(guardianName, 100),
    guardianRelationship: short(input.guardianRelationship, 40),
    guardianPhone,
    guardianEmail,
    startDate,
  };
}

export function applicationFromForm(form: FormData): ApplicationInput {
  const text = (key: string) => String(form.get(key) ?? "");
  return {
    firstName: text("firstName"),
    lastName: text("lastName"),
    dateOfBirth: text("dateOfBirth"),
    gender: text("gender"),
    classId: text("classId"),
    previousSchool: text("previousSchool"),
    homeAddress: text("homeAddress"),
    guardianName: text("guardianName"),
    guardianRelationship: text("guardianRelationship"),
    guardianPhone: text("guardianPhone"),
    guardianEmail: text("guardianEmail"),
    startDate: text("startDate"),
  };
}
