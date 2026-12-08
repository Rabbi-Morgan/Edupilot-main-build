// /no-access — where a signed-in person lands if they open a page their groups do not
// allow (e.g. a Parent opening /access/users). Shows no school data.
// Not in Figma; logged in docs/DESIGN-GAPS.md.
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";

export const metadata: Metadata = { title: "No access · Edupilot" };

export default function NoAccessPage() {
  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>You do not have access to that page</h1>
      </div>
      <AlertBanner tone="warning" title="Your groups do not allow this page">
        If you need it, ask your school Administrator to add you to the right group.
      </AlertBanner>
      <Link href="/" className={styles.buttonLink}>
        Go to my pages
      </Link>
    </AuthLayout>
  );
}
