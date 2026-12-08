// The school's switch for the public online form, and its intro line (School setup →
// Admissions). Off by default (owner's choice, S4).
import { getDb, type Db } from "@/db/client";
import { schoolProfiles, schools } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";

export async function getAdmissionSettings(actor: Actor, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [profile] = await tx
        .select({ open: schoolProfiles.applicationsOpen, intro: schoolProfiles.applicationsIntro })
        .from(schoolProfiles);
      const [school] = await tx.select({ slug: schools.slug }).from(schools);
      return { open: profile?.open ?? false, intro: profile?.intro ?? "", slug: school?.slug ?? "" };
    },
    db,
  );
}

export async function saveAdmissionSettings(actor: Actor, input: { open: boolean; intro: string }, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  const intro = input.intro.trim().slice(0, 200);
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [before] = await tx
        .select({ open: schoolProfiles.applicationsOpen, intro: schoolProfiles.applicationsIntro })
        .from(schoolProfiles);
      if (before && before.open === input.open && before.intro === intro) return;
      await tx.update(schoolProfiles).set({ applicationsOpen: input.open, applicationsIntro: intro, updatedAt: new Date() });
      await auditAs(tx, actor, {
        action: "admissions.settings_changed",
        summary: input.open === before?.open ? "Changed the online application intro" : `Turned ${input.open ? "on" : "off"} the online application form`,
        recordType: "admissions_settings",
        recordLabel: "Online applications",
        oldValue: before ?? null,
        newValue: { open: input.open, intro },
      });
    },
    db,
  );
}
