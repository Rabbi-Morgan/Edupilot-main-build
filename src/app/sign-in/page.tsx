// /sign-in — staff and parents sign in with a username, email or School ID and a password.
// Layout of Figma A02.1 (2027:2, mobile 2027:141); the password field is new (DESIGN-GAPS #155).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActor } from "@/features/auth/current-user";
import { safeNext } from "@/features/school-address/rules";
import { hostSchool } from "@/features/school-address/server";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import { SignInForm } from "@/features/auth/ui/SignInForm";
import styles from "@/features/auth/ui/auth-forms.module.css";

export const metadata: Metadata = { title: "Sign in · Edupilot" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (await getActor()) redirect("/");
  // S26: at the shared address, where to go at the school's own address afterwards.
  const { next } = await searchParams;
  const school = await hostSchool();
  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>{school ? `Sign in to ${school.name}` : "Sign in"}</h1>
        <p className={styles.lead}>Staff and parents: use your username, email or (parents) your child&apos;s School ID, and your password.</p>
      </div>
      <SignInForm next={typeof next === "string" ? safeNext(next, "") : undefined} />
    </AuthLayout>
  );
}
