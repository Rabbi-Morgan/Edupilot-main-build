// /sign-in — Figma A02.1 (2027:2, mobile 2027:141).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActor } from "@/features/auth/current-user";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import { SignInForm } from "@/features/auth/ui/SignInForm";
import styles from "@/features/auth/ui/auth-forms.module.css";

export const metadata: Metadata = { title: "Sign in · Edupilot" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (await getActor()) redirect("/");
  const { expired } = await searchParams;

  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>Sign in</h1>
        <p className={styles.lead}>
          {expired
            ? "That sign-in link has expired or was already used. Enter your email for a new one."
            : "Enter your school email. We will send a one-time sign-in link and a 6-digit code."}
        </p>
      </div>
      <SignInForm />
    </AuthLayout>
  );
}
