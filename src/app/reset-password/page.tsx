// /reset-password?token=… — where the reset email's link lands. Like /invite: opening the page
// uses nothing up; the button does. Not in Figma (DESIGN-GAPS #155).
import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { findOpenLink, RESET_MINUTES } from "@/features/auth/account-links";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import { sendToSchoolAddress } from "@/features/school-address/server";
import { SetPasswordForm } from "@/features/auth/ui/PasswordForms";
import styles from "@/features/auth/ui/auth-forms.module.css";

export const metadata: Metadata = { title: "Reset your password · Edupilot", referrer: "no-referrer", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const raw = (await searchParams).token;
  const token = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  const link = await findOpenLink(getDb(), token, "reset");
  // S26: the page opens at the person's school's own address.
  if (link) await sendToSchoolAddress(link.schoolSlug, `/reset-password?token=${encodeURIComponent(token)}`);

  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>Choose a new password</h1>
        {link ? (
          <p className={styles.lead}>
            For {link.fullName} ({link.username}) at {link.schoolName}. You will be signed out everywhere else.
          </p>
        ) : (
          <p className={styles.problem} role="alert">
            This reset link has expired or was already used. Links work once, for {RESET_MINUTES} minutes.
          </p>
        )}
      </div>
      {link ? <SetPasswordForm token={token} kind="reset" /> : <Link href="/forgot-password" className={styles.buttonLink}>Ask for a new link</Link>}
    </AuthLayout>
  );
}
