// The public application form at /apply/<school slug> (plan S4). Families are not signed in,
// so the school comes from the link.
//
// CROSS-SCHOOL ACCESS: `findSchoolBySlug` reads the `schools` table with the owner connection,
// because before sign-in there is no school to set for row-level security. It returns only the
// id and name for one exact slug. Everything after that goes through withSchool().
import { and, count, eq, gt } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { applications, classes, schoolProfiles, schools } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { recordAudit } from "@/features/audit/record";
import type { Theme } from "@/features/setup/themes";
import { InputError } from "@/lib/input-error";
import { cleanApplication, type ApplicationInput } from "./input";
import { nextApplicationReference } from "./reference";

// Spam limits for a form anyone can reach (owner's choice: no CAPTCHA). Real families send one
// or two; these stop a script filling the pipeline.
const PER_PHONE_PER_DAY = 3;
const PER_SCHOOL_PER_HOUR = 60;

export async function findSchoolBySlug(slug: string, db: Db = getDb()) {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  const [school] = await db.select({ id: schools.id, name: schools.name }).from(schools).where(eq(schools.slug, slug));
  return school ?? null;
}

// What the public page needs: is the form open, the school's look, and the classes to apply for.
export async function publicApplicationPage(slug: string, db: Db = getDb()) {
  const school = await findSchoolBySlug(slug, db);
  if (!school) return null;
  return withSchool(
    school.id,
    async (tx) => {
      const [profile] = await tx
        .select({
          open: schoolProfiles.applicationsOpen,
          intro: schoolProfiles.applicationsIntro,
          theme: schoolProfiles.theme,
          logoType: schoolProfiles.logoType,
          logoUpdatedAt: schoolProfiles.logoUpdatedAt,
          motto: schoolProfiles.motto,
          phone: schoolProfiles.phone,
          email: schoolProfiles.email,
        })
        .from(schoolProfiles);
      const classRows = await tx.select({ id: classes.id, name: classes.name, level: classes.level }).from(classes);
      return {
        school,
        open: profile?.open ?? false,
        intro: profile?.intro ?? "",
        theme: (profile?.theme ?? "indigo") as Theme,
        hasLogo: Boolean(profile?.logoType),
        logoVersion: profile?.logoUpdatedAt?.getTime() ?? 0,
        motto: profile?.motto ?? "",
        phone: profile?.phone ?? "",
        email: profile?.email ?? "",
        classes: classRows,
      };
    },
    db,
  );
}

export async function publicLogo(slug: string, db: Db = getDb()) {
  const school = await findSchoolBySlug(slug, db);
  if (!school) return null;
  return withSchool(
    school.id,
    async (tx) => {
      const [row] = await tx.select({ logo: schoolProfiles.logo, type: schoolProfiles.logoType }).from(schoolProfiles);
      return row?.logo && row.type ? { bytes: row.logo, type: row.type } : null;
    },
    db,
  );
}

// A family submits the form. `honeypot` is a field hidden from people; scripts fill it in.
export async function submitOnlineApplication(
  slug: string,
  input: ApplicationInput,
  honeypot: string,
  db: Db = getDb(),
): Promise<{ reference: string }> {
  const school = await findSchoolBySlug(slug, db);
  if (!school) throw new InputError("This application link is not valid.");
  // Pretend success to a script, so it learns nothing, but save nothing.
  if (honeypot.trim()) return { reference: "APP-RECEIVED" };

  return withSchool(
    school.id,
    async (tx) => {
      const [profile] = await tx.select({ open: schoolProfiles.applicationsOpen }).from(schoolProfiles);
      if (!profile?.open) throw new InputError("This school is not taking online applications at the moment.");
      const clean = await cleanApplication(tx, input);

      const dayAgo = new Date(Date.now() - 86_400_000);
      const hourAgo = new Date(Date.now() - 3_600_000);
      const [samePhone] = await tx
        .select({ n: count() })
        .from(applications)
        .where(and(eq(applications.guardianPhone, clean.guardianPhone), gt(applications.createdAt, dayAgo)));
      if (samePhone.n >= PER_PHONE_PER_DAY) {
        throw new InputError("We already have several applications from this phone number today. Please call the school.");
      }
      const [recent] = await tx
        .select({ n: count() })
        .from(applications)
        .where(and(eq(applications.source, "online"), gt(applications.createdAt, hourAgo)));
      if (recent.n >= PER_SCHOOL_PER_HOUR) throw new InputError("The form is very busy. Please try again in an hour.");

      const reference = await nextApplicationReference(tx);
      const [created] = await tx
        .insert(applications)
        .values({ schoolId: school.id, reference, source: "online", ...clean })
        .returning({ id: applications.id });
      await recordAudit(tx, {
        schoolId: school.id,
        actorUserId: null,
        actorName: clean.guardianName,
        source: "Online application form",
        action: "application.submitted",
        summary: `Online application ${reference} for ${clean.firstName} ${clean.lastName} (${clean.className})`,
        recordType: "application",
        recordId: created.id,
        recordLabel: `${clean.firstName} ${clean.lastName}`,
        newValue: { reference, ...clean },
      });
      return { reference };
    },
    db,
  );
}
