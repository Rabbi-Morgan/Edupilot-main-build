// /practice/reset?token= — the emailed reset link. The token is only used up when the form
// is sent, so an email scanner opening the link does not spend it.
import type { Metadata } from "next";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { PRACTICE_POINTS, PRACTICE_TAGLINE } from "@/features/practice/ui/brand";
import { PracticeResetForm } from "@/features/practice/ui/AccountForms";

export const metadata: Metadata = { title: "New password · Edupilot Practice" };

export default async function PracticeResetPage({ searchParams }: PageProps<"/practice/reset">) {
  const { token } = await searchParams;
  return (
    <AuthLayout tagline={PRACTICE_TAGLINE} points={PRACTICE_POINTS}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Choose a new password</h1>
        <p className={styles.lead}>You will be signed in on this device. Other devices are signed out.</p>
      </div>
      <PracticeResetForm token={typeof token === "string" ? token : ""} />
    </AuthLayout>
  );
}
