// The pupil file the platform owner checked when the school was added (Platform Console, Add
// school step 4). Shown on Pupils → Import, so the Administrator can download it and import it
// once classes are set up. The school's role may only read it (onboarding_files grant).
import { desc } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { onboardingFiles, type OnboardingFile } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";

export async function getOnboardingFile(actor: Actor, db: Db = getDb()): Promise<OnboardingFile | null> {
  assertCan(actor, "pupils.edit");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [file] = await tx.select().from(onboardingFiles).orderBy(desc(onboardingFiles.createdAt)).limit(1);
      return file ?? null;
    },
    db,
  );
}
