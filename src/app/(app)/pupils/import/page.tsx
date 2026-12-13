// /pupils/import — Figma A05.3 Import pupils (desktop 2042:524, mobile 2049:2067).
// A file checked by the platform owner when the school was added is offered first (no Figma
// frame: an AlertBanner; DESIGN-GAPS). S21: bulk pupil photos below the import.
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { requirePermission } from "@/features/auth/current-user";
import { getOnboardingFile } from "@/features/pupils/onboarding-file";
import { ImportPupils } from "@/features/pupils/ui/ImportPupils";
import { PhotoImport } from "@/features/pupils/ui/PhotoImport";

export const metadata: Metadata = { title: "Import pupils · Edupilot" };

export default async function ImportPupilsPage() {
  const actor = await requirePermission("pupils.edit");
  const file = await getOnboardingFile(actor);
  return (
    <>
      {file && (
        <AlertBanner title={`Your pupil file from setting up Edupilot: ${file.fileName}`}>
          {file.rowsReady === 1 ? "1 row was" : `${file.rowsReady} rows were`} ready{file.rowsToFix ? ` and ${file.rowsToFix} needed fixing` : ""} when it was checked.{" "}
          <a href="/pupils/import/onboarding-file" download>
            Download it as CSV
          </a>
          , fix any rows, then import it below once your classes are set up.
        </AlertBanner>
      )}
      <ImportPupils />
      {/* S21: photos for pupils already imported (no Figma frame; DESIGN-GAPS). */}
      <div style={{ marginTop: 24 }}>
        <PhotoImport />
      </div>
    </>
  );
}
