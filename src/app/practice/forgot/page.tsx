// /practice/forgot — "Forgot it? Reset by email" on Figma Q01.1.
import type { Metadata } from "next";
import Link from "next/link";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { PRACTICE_POINTS, PRACTICE_TAGLINE } from "@/features/practice/ui/brand";
import { PracticeForgotForm } from "@/features/practice/ui/AccountForms";

export const metadata: Metadata = { title: "Reset password · Edupilot Practice" };

export default function PracticeForgotPage() {
  return (
    <AuthLayout tagline={PRACTICE_TAGLINE} points={PRACTICE_POINTS}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Reset your password</h1>
        <p className={styles.lead}>Enter your email. We will send a link to choose a new password.</p>
      </div>
      <PracticeForgotForm />
      <p className={styles.lead}>
        <Link href="/practice/sign-in" className={styles.link}>Back to sign in</Link>
      </p>
    </AuthLayout>
  );
}
