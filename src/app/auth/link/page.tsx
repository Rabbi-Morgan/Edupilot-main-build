// /auth/link?token=… — where the sign-in email's link lands (S11, brief 15.2). Opening the page
// signs nobody in: the Sign in button does. Mail scanners (company filters, antivirus) open
// links to check them, and used to use the link up before the person clicked it.
// Not in Figma (docs/DESIGN-GAPS.md): built with the A02 sign-in layout.
import type { Metadata } from "next";
import { Button } from "@/components/Button/Button";
import { signInWithLinkAction } from "@/features/auth/actions";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";

export const metadata: Metadata = { title: "Sign in · Edupilot", referrer: "no-referrer", robots: { index: false } };

export default async function SignInLinkPage({ searchParams }: PageProps<"/auth/link">) {
  const raw = (await searchParams).token;
  const token = (Array.isArray(raw) ? raw[0] : raw) ?? "";

  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>Sign in to Edupilot</h1>
        <p className={styles.lead}>Press the button to finish signing in on this device.</p>
      </div>
      <form action={signInWithLinkAction} className={styles.form}>
        <input type="hidden" name="token" value={token} />
        <Button type="submit" className={styles.full}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
