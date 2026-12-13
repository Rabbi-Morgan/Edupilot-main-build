// /invite?token=… — where the invitation email's link lands. Opening the page uses nothing up
// (mail scanners open links to check them): it only shows "Set your password". The link is
// used once, when the person presses the button with an acceptable password.
// Not in Figma (DESIGN-GAPS #155): built with the A02 sign-in layout.
import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { findOpenLink } from "@/features/auth/account-links";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import { sendToSchoolAddress } from "@/features/school-address/server";
import { SetPasswordForm } from "@/features/auth/ui/PasswordForms";
import styles from "@/features/auth/ui/auth-forms.module.css";

export const metadata: Metadata = { title: "Set your password · Edupilot", referrer: "no-referrer", robots: { index: false } };

export default async function InvitePage({ searchParams }: PageProps<"/invite">) {
  const raw = (await searchParams).token;
  const token = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  const link = await findOpenLink(getDb(), token, "invitation");
  // S26: the page opens at the person's school's own address.
  if (link) await sendToSchoolAddress(link.schoolSlug, `/invite?token=${encodeURIComponent(token)}`);

  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>Set your password</h1>
        {link ? (
          <p className={styles.lead}>
            Welcome, {link.fullName}. Your username at {link.schoolName} is <strong>{link.username}</strong>. Choose a password to finish.
          </p>
        ) : (
          <p className={styles.problem} role="alert">
            This invitation has expired or was already used. Ask the school&apos;s Administrator to send a new one.
          </p>
        )}
      </div>
      {link ? <SetPasswordForm token={token} kind="invitation" /> : <Link href="/sign-in" className={styles.buttonLink}>Go to sign in</Link>}
    </AuthLayout>
  );
}
