// /notices/new — New broadcast (Figma A14.d2 / A14.m2). Needs "Send important notices".
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requirePermission } from "@/features/auth/current-user";
import { BODY_MAX, broadcastForm, TITLE_MAX } from "@/features/notices/broadcasts";
import { BroadcastForm } from "@/features/notices/ui/BroadcastForm";
import styles from "@/features/pupils/ui/people.module.css";

export const metadata: Metadata = { title: "New broadcast · Edupilot" };

export default async function NewBroadcastPage() {
  const actor = await requirePermission("notices.send");
  const form = await broadcastForm(actor);
  return (
    <div className={styles.page}>
      <PageHeader title="New broadcast" subtitle="Send one message to many parents." />
      {!form.on ? (
        <AlertBanner tone="warning" title="Important notices are switched off">
          Turn on “Important notices” in School setup → Notifications to send one.
        </AlertBanner>
      ) : (
        <BroadcastForm schoolName={form.schoolName} levels={form.levels} arms={form.arms} channels={form.channels} titleMax={TITLE_MAX} bodyMax={BODY_MAX} />
      )}
    </div>
  );
}
