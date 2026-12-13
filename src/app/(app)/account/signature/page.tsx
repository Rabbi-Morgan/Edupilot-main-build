// /account/signature — "My signature" (Figma A07.22 class teacher 2129:2175, A07.23 Head of
// School 2129:2439; phone A07.m22, A07.m23). Directors sign above "Head of School", class
// teachers above "Class teacher". Both are frozen onto a class's cards when it is approved.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requireActor } from "@/features/auth/current-user";
import { getMySignature, signatureRole } from "@/features/signatures/service";
import { SignaturePad } from "@/features/signatures/ui/SignaturePad";
import styles from "@/features/signatures/ui/signature.module.css";

export const metadata: Metadata = { title: "My signature · Edupilot" };

export default async function MySignaturePage() {
  const actor = await requireActor();
  if (!signatureRole(actor)) redirect("/no-access");
  const mine = await getMySignature(actor);
  const director = mine.role === "director";
  return (
    <div className={styles.stack}>
      <PageHeader
        title="My signature"
        subtitle={director ? "Printed above Head of School on every report card." : "Printed above Class teacher on report cards you write."}
      />
      {director ? (
        <AlertBanner tone="warning" title="Applies to the whole school">
          The signature is added when a class is approved. Reopening a class removes it.
        </AlertBanner>
      ) : (
        <AlertBanner tone="info" title="Only you can change your signature">
          Every change is recorded with the date and time.
        </AlertBanner>
      )}
      <SignaturePad name={actor.fullName} role={director ? "Head of School" : "Class teacher"} current={mine.image} />
      <p className={styles.note}>
        {director
          ? "Changing your signature does not alter reports already published."
          : "The signature is added when your class's results are approved."}
      </p>
    </div>
  );
}
