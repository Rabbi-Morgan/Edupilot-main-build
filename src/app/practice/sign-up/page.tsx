// /practice/sign-up — Figma Q01.m2 Create account (2078:174). Free for outside pupils.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { PRACTICE_POINTS, PRACTICE_TAGLINE } from "@/features/practice/ui/brand";
import { PracticeSignUpForm } from "@/features/practice/ui/AccountForms";
import { getPracticeUser } from "@/features/practice/session";

export const metadata: Metadata = { title: "Create account · Edupilot Practice" };

export default async function PracticeSignUpPage() {
  if (await getPracticeUser()) redirect("/practice");
  return (
    <AuthLayout tagline={PRACTICE_TAGLINE} points={PRACTICE_POINTS}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Create an account</h1>
        <p className={styles.lead}>Free. Practise as often as you like.</p>
      </div>
      <PracticeSignUpForm />
      <p className={styles.lead}>
        Already have an account? <Link href="/practice/sign-in" className={styles.link}>Sign in</Link>
      </p>
    </AuthLayout>
  );
}
