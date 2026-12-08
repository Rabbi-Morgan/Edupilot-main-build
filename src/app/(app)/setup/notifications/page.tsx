// /setup/notifications — an on/off switch per notification type for this school.
// No Figma frame (docs/DESIGN-GAPS.md): a card with one row per type and the Figma
// checkbox. Switches are stored now and obeyed by the sender from S10. Sign-in emails
// are not listed: people must always be able to sign in.
import type { Metadata } from "next";
import { requirePermission } from "@/features/auth/current-user";
import { lastChange } from "@/features/setup/last-change";
import { getNotificationSwitches } from "@/features/setup/notifications";
import { LastChange } from "@/features/setup/ui/LastChange";
import { NotificationSwitch } from "@/features/setup/ui/NotificationSwitch";
import { SetupHeader } from "@/features/setup/ui/SetupHeader";
import styles from "@/features/setup/ui/setup.module.css";

export const metadata: Metadata = { title: "Notifications · Edupilot" };

export default async function NotificationsPage() {
  const actor = await requirePermission("school.manage");
  const [switches, change] = await Promise.all([getNotificationSwitches(actor), lastChange(actor, ["notification"])]);

  return (
    <div className={styles.page}>
      <SetupHeader current="notifications" />
      <section className={styles.card} aria-labelledby="switches-title">
        <div>
          <h2 id="switches-title" className={styles.cardTitle}>
            Messages the school sends
          </h2>
          <p className={styles.muted}>Ticked messages are sent. Each change is saved straight away.</p>
        </div>
        <ul className={styles.switchList}>
          {switches.map((s) => (
            <li key={s.key} className={styles.switchRow}>
              <div>
                <p className={styles.switchName}>{s.label}</p>
                <p className={styles.muted}>{s.description}</p>
              </div>
              <NotificationSwitch type={s.key} label={s.label} enabled={s.enabled} />
            </li>
          ))}
        </ul>
      </section>
      <LastChange change={change} />
    </div>
  );
}
