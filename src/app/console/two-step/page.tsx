// /console/two-step — the second step of the console sign-in (plan S19): a code from an
// authenticator app. The first time, the owner scans a QR code to set the app up. No Figma
// frame (the A02 layout, like the console sign-in); logged in docs/DESIGN-GAPS.md.
import type { Metadata } from "next";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { requirePendingOwner } from "@/features/platform/session";
import { twoStepSetup } from "@/features/platform/two-step";
import { CONSOLE_POINTS, CONSOLE_TAGLINE } from "@/features/platform/ui/brand";
import { ConsoleSecondStepForm, ConsoleTwoStepSetupForm } from "@/features/platform/ui/ConsoleForms";

export const metadata: Metadata = { title: "Two-step sign-in · Edupilot Platform Console", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ConsoleTwoStepPage() {
  const pending = await requirePendingOwner();
  const setup = pending.twoStepOn ? null : await twoStepSetup(pending);
  return (
    <AuthLayout tagline={CONSOLE_TAGLINE} points={CONSOLE_POINTS}>
      <div className={styles.heading}>
        <h1 className={styles.title}>{setup ? "Set up two-step sign-in" : "Two-step sign-in"}</h1>
        <p className={styles.lead}>
          {setup ? "The console can change every school, so it asks for a code from your phone as well as your password." : `Signed in as ${pending.email}.`}
        </p>
      </div>
      {setup ? <ConsoleTwoStepSetupForm qrDataUrl={setup.qrDataUrl} secret={setup.secret} /> : <ConsoleSecondStepForm />}
    </AuthLayout>
  );
}
