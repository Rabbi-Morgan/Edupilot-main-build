// /practice/sign-in — Figma Q01.1 (2078:108), phone Q01.m1 (2078:152).
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { PRACTICE_POINTS, PRACTICE_TAGLINE } from "@/features/practice/ui/brand";
import { PracticeSignInForm } from "@/features/practice/ui/AccountForms";
import { getPracticeUser } from "@/features/practice/session";

export const metadata: Metadata = { title: "Sign in · Edupilot Practice" };

export default async function PracticeSignInPage({ searchParams }: PageProps<"/practice/sign-in">) {
  if (await getPracticeUser()) redirect("/practice");
  const { link } = await searchParams;
  return (
    <AuthLayout tagline={PRACTICE_TAGLINE} points={PRACTICE_POINTS}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Sign in</h1>
        <p className={styles.lead}>
          {link ? "That Practice link has expired or was already used. Open Practice again from the parent app, or sign in." : "Welcome back. Continue where you stopped."}
        </p>
      </div>
      <PracticeSignInForm />
      <p className={styles.lead}>
        New to Edupilot Practice? <Link href="/practice/sign-up" className={styles.link}>Create a free account</Link>
      </p>
    </AuthLayout>
  );
}
