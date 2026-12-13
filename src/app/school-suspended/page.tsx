// /school-suspended — where a signed-in person lands while the platform owner has suspended their
// school (Platform Console, Figma P01.7: "Staff and parents cannot sign in. Data is kept."). A gate
// phone that is already signed in is sent to /gate instead and keeps recording scans.
// Not in Figma; logged in docs/DESIGN-GAPS.md.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { signOutAction } from "@/features/auth/actions";
import { requireActor } from "@/features/auth/current-user";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";

export const metadata: Metadata = { title: "School suspended · Edupilot" };

export default async function SchoolSuspendedPage() {
  const actor = await requireActor();
  if (actor.school.status !== "suspended") redirect("/");
  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>{actor.schoolName} is suspended on Edupilot</h1>
      </div>
      <AlertBanner tone="warning" title="Nobody at the school can use Edupilot for now">
        The school&apos;s records are kept safe. Please contact the school&apos;s office.
      </AlertBanner>
      <form action={signOutAction}>
        <button type="submit" className={styles.buttonLink}>
          Sign out
        </button>
      </form>
    </AuthLayout>
  );
}
