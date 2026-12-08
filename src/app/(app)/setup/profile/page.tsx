// /setup/profile — Figma A03.1 School profile (desktop 2039:74, mobile 2049:712).
// Name, contact details, bank account, logo and colour theme. Needs "Manage school setup".
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { lastChange } from "@/features/setup/last-change";
import { getProfile } from "@/features/setup/profile";
import { LastChange } from "@/features/setup/ui/LastChange";
import { ProfileForm } from "@/features/setup/ui/ProfileForm";
import styles from "@/features/setup/ui/setup.module.css";

export const metadata: Metadata = { title: "School profile · Edupilot" };

export default async function ProfilePage() {
  const actor = await requirePermission("school.manage");
  const [profile, change] = await Promise.all([getProfile(actor), lastChange(actor, ["school"])]);
  // ?v= changes whenever the logo does, so the browser fetches the new one.
  const logoUrl = profile.hasLogo ? `/school/logo?v=${profile.logoUpdatedAt?.getTime() ?? 0}` : null;

  return (
    <div className={styles.page}>
      {/* A new key after each save: Discard then resets to what was saved last. */}
      <ProfileForm key={JSON.stringify(profile)} profile={profile} logoUrl={logoUrl} />
      <LastChange change={change} />
    </div>
  );
}
