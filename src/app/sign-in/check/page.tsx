// /sign-in/check — Figma A02.2 (2027:50): enter the 6-digit code from the email.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readPendingEmail } from "@/features/auth/cookies";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import { CodeForm } from "@/features/auth/ui/CodeForm";
import styles from "@/features/auth/ui/auth-forms.module.css";

export const metadata: Metadata = { title: "Check your email · Edupilot" };

// "grace@wakefield.edu.ng" → "g***@wakefield.edu.ng", as in Figma.
function mask(email: string) {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 1)}***@${domain}`;
}

export default async function CheckEmailPage() {
  const email = await readPendingEmail();
  if (!email) redirect("/sign-in");

  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>Check your email</h1>
        <p className={styles.lead}>
          If {mask(email)} is on record, we sent a sign-in link and a 6-digit code. Click the link,
          or enter the code below.
        </p>
      </div>
      <CodeForm />
    </AuthLayout>
  );
}
