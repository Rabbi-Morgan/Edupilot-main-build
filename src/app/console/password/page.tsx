// /console/password?token= — the link printed by `npm run console:owner`. Opening it only shows
// the form; the link is used up when the form is sent with a good password.
import type { Metadata } from "next";
import Link from "next/link";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { passwordLinkOpen } from "@/features/platform/accounts";
import { CONSOLE_POINTS, CONSOLE_TAGLINE } from "@/features/platform/ui/brand";
import { ConsolePasswordForm } from "@/features/platform/ui/ConsoleForms";

export const metadata: Metadata = { title: "Choose a password · Edupilot Platform Console", robots: { index: false } };

export default async function ConsolePasswordPage({ searchParams }: PageProps<"/console/password">) {
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";
  const open = await passwordLinkOpen(value);
  return (
    <AuthLayout tagline={CONSOLE_TAGLINE} points={CONSOLE_POINTS}>
      <div className={styles.heading}>
        <h1 className={styles.title}>{open ? "Choose your password" : "This link does not work"}</h1>
        <p className={styles.lead}>
          {open
            ? "You will be signed in to the Platform Console on this device. Other devices are signed out."
            : "It has expired or was already used. Run npm run console:owner again for a new one."}
        </p>
      </div>
      {open ? <ConsolePasswordForm token={value} /> : <Link href="/console/sign-in" className={styles.link}>Go to sign in</Link>}
    </AuthLayout>
  );
}
