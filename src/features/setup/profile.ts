// School profile and branding (Figma A03.1): name, contact details, colour theme, logo
// and the bank account parents pay into.
// Reading needs only a signed-in person of the school (branding shows on every page);
// changing needs "Manage school setup".
import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { schoolProfiles, schools } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { auditSetup, SetupInputError, trimAll } from "./shared";
import { THEMES, type Theme } from "./themes";

export { THEMES, type Theme } from "./themes";

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export type ProfileInput = {
  name: string;
  shortName: string;
  motto: string;
  // S8: printed under the Head of School signature line on report cards.
  headName: string;
  schoolType: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  theme: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
};

export type Profile = ProfileInput & { hasLogo: boolean; logoUpdatedAt: Date | null };

// The columns of school_profiles that the form edits (everything but the logo).
const PROFILE_FIELDS = {
  shortName: schoolProfiles.shortName,
  motto: schoolProfiles.motto,
  headName: schoolProfiles.headName,
  schoolType: schoolProfiles.schoolType,
  address: schoolProfiles.address,
  phone: schoolProfiles.phone,
  email: schoolProfiles.email,
  website: schoolProfiles.website,
  theme: schoolProfiles.theme,
  bankName: schoolProfiles.bankName,
  bankAccountName: schoolProfiles.bankAccountName,
  bankAccountNumber: schoolProfiles.bankAccountNumber,
  logoType: schoolProfiles.logoType,
  logoUpdatedAt: schoolProfiles.logoUpdatedAt,
};

export async function getProfile(actor: Actor, db: Db = getDb()): Promise<Profile> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [school] = await tx.select({ name: schools.name }).from(schools);
      const [row] = await tx.select(PROFILE_FIELDS).from(schoolProfiles);
      const { logoType, logoUpdatedAt, ...fields } = row;
      return { name: school.name, ...fields, hasLogo: logoType !== null, logoUpdatedAt };
    },
    db,
  );
}

// What every signed-in page needs: theme and whether there is a logo. Cheap (no logo bytes).
export async function getBranding(schoolId: string, db: Db = getDb()) {
  return withSchool(
    schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ theme: schoolProfiles.theme, logoType: schoolProfiles.logoType, logoUpdatedAt: schoolProfiles.logoUpdatedAt })
        .from(schoolProfiles);
      return {
        theme: (row?.theme ?? "indigo") as Theme,
        hasLogo: Boolean(row?.logoType),
        logoVersion: row?.logoUpdatedAt?.getTime() ?? 0,
      };
    },
    db,
  );
}

function validate(input: ProfileInput): ProfileInput {
  const clean = trimAll(input);
  if (!clean.name) throw new SetupInputError("Enter the school name.");
  if (!THEMES.some((t) => t.key === clean.theme)) throw new SetupInputError("Pick a colour theme.");
  if (clean.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) {
    throw new SetupInputError("Enter a valid school email, or leave it empty.");
  }
  clean.bankAccountNumber = clean.bankAccountNumber.replace(/\s/g, "");
  if (clean.bankAccountNumber && !/^\d{6,20}$/.test(clean.bankAccountNumber)) {
    throw new SetupInputError("The account number should be digits only.");
  }
  // A half-filled bank account would show parents wrong payment details.
  const bank = [clean.bankName, clean.bankAccountName, clean.bankAccountNumber];
  if (bank.some(Boolean) && !bank.every(Boolean)) {
    throw new SetupInputError("Fill in bank name, account name and account number, or leave all three empty.");
  }
  return clean;
}

export async function updateProfile(actor: Actor, input: ProfileInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  const clean = validate(input);

  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [school] = await tx.select({ name: schools.name }).from(schools);
      const [row] = await tx.select(PROFILE_FIELDS).from(schoolProfiles);
      const before: Record<string, string> = { ...row, name: school.name } as never;

      // Only the fields that changed go into the audit record.
      const oldValue: Record<string, string> = {};
      const newValue: Record<string, string> = {};
      for (const [key, value] of Object.entries(clean)) {
        if (before[key] !== value) {
          oldValue[key] = before[key];
          newValue[key] = value;
        }
      }
      if (Object.keys(newValue).length === 0) return;

      const { name, ...profile } = clean;
      if (name !== school.name) await tx.update(schools).set({ name }).where(eq(schools.id, actor.schoolId));
      await tx
        .update(schoolProfiles)
        .set({ ...profile, updatedAt: new Date() })
        .where(eq(schoolProfiles.schoolId, actor.schoolId));

      await auditSetup(tx, actor, {
        action: "school.profile_updated",
        summary: `Changed school profile: ${Object.keys(newValue).join(", ")}`,
        recordType: "school",
        recordId: actor.schoolId,
        recordLabel: name,
        oldValue,
        newValue,
      });
    },
    db,
  );
}

// Works out the real file type from the first bytes, so a renamed file cannot pretend
// to be an image. SVG is text, so it is recognised by its <svg tag.
export function detectLogoType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const head = bytes.subarray(0, 1024).toString("utf8").trimStart().toLowerCase();
  if ((head.startsWith("<svg") || head.startsWith("<?xml")) && head.includes("<svg")) {
    return "image/svg+xml";
  }
  return null;
}

export async function setLogo(actor: Actor, bytes: Buffer, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  if (bytes.length === 0) throw new SetupInputError("Choose a logo file.");
  if (bytes.length > LOGO_MAX_BYTES) throw new SetupInputError("The logo must be 2 MB or smaller.");
  const type = detectLogoType(bytes);
  if (!type) throw new SetupInputError("The logo must be a PNG, SVG or JPG image.");

  await withSchool(
    actor.schoolId,
    async (tx) => {
      await tx
        .update(schoolProfiles)
        .set({ logo: bytes, logoType: type, logoUpdatedAt: new Date(), updatedAt: new Date() })
        .where(eq(schoolProfiles.schoolId, actor.schoolId));
      await auditSetup(tx, actor, {
        action: "school.logo_changed",
        summary: "Uploaded a new school logo",
        recordType: "school",
        recordId: actor.schoolId,
        newValue: { type, bytes: bytes.length },
      });
    },
    db,
  );
}

export async function removeLogo(actor: Actor, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      await tx
        .update(schoolProfiles)
        .set({ logo: null, logoType: null, logoUpdatedAt: new Date(), updatedAt: new Date() })
        .where(eq(schoolProfiles.schoolId, actor.schoolId));
      await auditSetup(tx, actor, {
        action: "school.logo_removed",
        summary: "Removed the school logo",
        recordType: "school",
        recordId: actor.schoolId,
      });
    },
    db,
  );
}

// The logo bytes for GET /school/logo. Any signed-in person of the school may see it.
export async function getLogo(actor: Actor, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ logo: schoolProfiles.logo, type: schoolProfiles.logoType })
        .from(schoolProfiles);
      return row?.logo && row.type ? { bytes: row.logo, type: row.type } : null;
    },
    db,
  );
}
