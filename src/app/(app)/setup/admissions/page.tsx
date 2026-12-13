// /setup/admissions — turn the public online application form on or off (S4, owner's choice:
// off by default). No Figma frame (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import { schoolOrigin } from "@/features/school-address/server";
import { getAdmissionSettings } from "@/features/admissions/settings";
import { AdmissionSettingsForm } from "@/features/admissions/ui/AdmissionSettingsForm";
import { requirePermission } from "@/features/auth/current-user";
import { lastChange } from "@/features/setup/last-change";
import { LastChange } from "@/features/setup/ui/LastChange";
import { SetupHeader } from "@/features/setup/ui/SetupHeader";
import styles from "@/features/setup/ui/setup.module.css";

export const metadata: Metadata = { title: "Online applications · Edupilot" };

export default async function AdmissionSettingsPage() {
  const actor = await requirePermission("school.manage");
  const [settings, change] = await Promise.all([getAdmissionSettings(actor), lastChange(actor, ["admissions_settings"])]);
  return (
    <div className={styles.page}>
      <SetupHeader current="admissions" />
      <AdmissionSettingsForm open={settings.open} intro={settings.intro} link={`${schoolOrigin(settings.slug)}/apply/${settings.slug}`} />
      <LastChange change={change} />
    </div>
  );
}
