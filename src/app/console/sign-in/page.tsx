// /console/sign-in — the platform owner's sign-in. Separate from the school sign-in: its own
// accounts and cookie (docs/PLATFORM-CONSOLE.md). No Figma frame: the A02 / Q01.1 layout.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { getOwner } from "@/features/platform/session";
import { CONSOLE_POINTS, CONSOLE_TAGLINE } from "@/features/platform/ui/brand";
import { ConsoleSignInForm } from "@/features/platform/ui/ConsoleForms";

export const metadata: Metadata = { title: "Sign in · Edupilot Platform Console", robots: { index: false } };

export default async function ConsoleSignInPage() {
  if (await getOwner()) redirect("/console/schools");
  return (
    <AuthLayout tagline={CONSOLE_TAGLINE} points={CONSOLE_POINTS}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Platform Console</h1>
        <p className={styles.lead}>For the people who run Edupilot. School staff sign in at /sign-in.</p>
      </div>
      <ConsoleSignInForm />
      <p className={styles.lead}>Forgot your password? Run npm run console:owner again for a new link.</p>
    </AuthLayout>
  );
}
