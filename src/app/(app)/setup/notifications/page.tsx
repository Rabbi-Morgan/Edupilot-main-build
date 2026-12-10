// /setup/notifications — Delivery settings (Figma A14 menu; no frame, docs/DESIGN-GAPS.md):
// an on/off switch per notification type, obeyed by the S10 message queue, then the channels
// (SMS and WhatsApp through the school's own Termii account) and the absence message time.
// Invitation and password-reset emails are not listed: people must always be able to sign in.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Input } from "@/components/Input/Input";
import { requirePermission } from "@/features/auth/current-user";
import { lastChange } from "@/features/setup/last-change";
import { saveDeliverySettingsAction } from "@/features/notices/actions";
import { getDeliverySettings } from "@/features/notices/channels";
import { getNotificationSwitches } from "@/features/setup/notifications";
import { LastChange } from "@/features/setup/ui/LastChange";
import { NotificationSwitch } from "@/features/setup/ui/NotificationSwitch";
import { SetupHeader } from "@/features/setup/ui/SetupHeader";
import styles from "@/features/setup/ui/setup.module.css";

export const metadata: Metadata = { title: "Notifications · Edupilot" };

export default async function NotificationsPage() {
  const actor = await requirePermission("school.manage");
  const [switches, delivery, change] = await Promise.all([getNotificationSwitches(actor), getDeliverySettings(actor), lastChange(actor, ["notification"])]);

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
      <section className={styles.card} aria-labelledby="channels-title">
        <div>
          <h2 id="channels-title" className={styles.cardTitle}>
            How messages are sent
          </h2>
          <p className={styles.muted}>
            Email is always on. SMS and WhatsApp go through the school&apos;s own Termii account, so the school pays for each message. Absence
            messages go out on school days at the time below, to families whose child has not been scanned in or ticked present.
          </p>
        </div>
        <ActionForm action={saveDeliverySettingsAction} submitLabel="Save delivery settings">
          <Input label="Absence messages go out at" name="absenceSendAt" type="time" required defaultValue={delivery.absenceSendAt} helper="Before 11:00, so parents hear early" />
          <Checkbox label="Send SMS" name="sms" defaultChecked={delivery.sms} />
          <Checkbox label="Send WhatsApp messages" name="whatsapp" defaultChecked={delivery.whatsapp} />
          <Input label="Termii sender ID" name="senderId" maxLength={11} defaultValue={delivery.senderId} helper="As registered with Termii, 3 to 11 letters" />
          <Input
            label="Termii API key"
            name="apiKey"
            type="password"
            autoComplete="off"
            placeholder={delivery.hasKey ? "Saved. Leave blank to keep it" : ""}
            helper="Stored encrypted and never shown again."
          />
        </ActionForm>
      </section>
      <LastChange change={change} />
    </div>
  );
}
