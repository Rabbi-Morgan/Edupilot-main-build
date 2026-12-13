// Reads the signed-in school's own feature switches inside withSchool (RLS lets a school read
// only its own row of `schools`).
import { schools } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import { featuresOf, type Features } from "./rules";

export async function readFeatures(tx: TenantTx): Promise<Features> {
  const [row] = await tx
    .select({
      featureGate: schools.featureGate,
      featureFees: schools.featureFees,
      featurePayroll: schools.featurePayroll,
      featureIdCards: schools.featureIdCards,
      featureLandscapeCards: schools.featureLandscapeCards,
      featureSms: schools.featureSms,
      featureParentPortal: schools.featureParentPortal,
    })
    .from(schools);
  if (!row) throw new Error("The school's own row is not readable: is withSchool in use?");
  return featuresOf(row);
}
