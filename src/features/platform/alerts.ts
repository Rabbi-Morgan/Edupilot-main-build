// S24 platform alerts (Figma P04 "Hosting and alerts"): failed or missing backups, licence
// renewals, hosting bills and the hosting card. Each alert is sent once: platform_alerts keeps
// kind + key, so a repeated tick sends nothing new. Recipients: ALERT_EMAIL plus the addresses in
// the alert settings; each kind can be turned off there.
//
// CENTRAL PLATFORM DATA: platform_settings and platform_alerts, on the owner connection.
import { desc, eq } from "drizzle-orm";
import { getEnv } from "@/config/env";
import { getDb, type Db, type DbOrTx } from "@/db/client";
import { platformAlerts, platformSettings } from "@/db/schema";
import { sendEmail } from "@/features/email/send";
import { isValidEmail } from "@/features/auth/identifiers";
import { escapeHtml } from "@/lib/html";
import { InputError } from "@/lib/input-error";
import { assertOwnerRole, type Owner } from "./accounts";
import { recordPlatformAudit } from "./audit";

export type AlertKind = "backup" | "renewal" | "hosting";
export type PlatformSettings = typeof platformSettings.$inferSelect;

export async function readSettings(db: DbOrTx = getDb()): Promise<PlatformSettings> {
  const [row] = await db.select().from(platformSettings).where(eq(platformSettings.id, 1));
  if (row) return row;
  // The migration adds the row; this keeps a fresh database working too.
  const [made] = await db.insert(platformSettings).values({ id: 1 }).onConflictDoNothing().returning();
  return made ?? (await db.select().from(platformSettings).where(eq(platformSettings.id, 1)))[0];
}

export function alertRecipients(settings: Pick<PlatformSettings, "alertEmails">, alertEmail: string | undefined): string[] {
  const extra = settings.alertEmails.split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
  return [...new Set([...(alertEmail ? [alertEmail.toLowerCase()] : []), ...extra])];
}

const KIND_ON: Record<AlertKind, keyof PlatformSettings> = { backup: "alertBackups", renewal: "alertRenewals", hosting: "alertHosting" };

// Sends the alert unless the same kind + key was sent before or the kind is turned off. Returns
// whether it was sent (recorded) now.
export async function sendAlertOnce(alert: { kind: AlertKind; key: string; subject: string; text: string }, db: Db = getDb()): Promise<boolean> {
  const settings = await readSettings(db);
  if (!settings[KIND_ON[alert.kind]]) return false;
  const [made] = await db
    .insert(platformAlerts)
    .values({ kind: alert.kind, key: alert.key, message: alert.subject })
    .onConflictDoNothing()
    .returning({ id: platformAlerts.id });
  if (!made) return false;
  for (const to of alertRecipients(settings, getEnv().ALERT_EMAIL)) {
    await sendEmail({ to, subject: `Edupilot alert: ${alert.subject}`, text: alert.text, html: `<p>${escapeHtml(alert.text).replace(/\n/g, "<br>")}</p>` });
  }
  return true;
}

export async function recentAlerts(db: Db = getDb(), limit = 20) {
  return db.select().from(platformAlerts).orderBy(desc(platformAlerts.sentAt)).limit(limit);
}

export type AlertSettingsInput = { alertEmails: string; alertBackups: boolean; alertRenewals: boolean; alertHosting: boolean; invoiceBankDetails: string };

export async function saveAlertSettings(owner: Owner, input: AlertSettingsInput, db: Db = getDb()): Promise<void> {
  assertOwnerRole(owner);
  const emails = input.alertEmails.split(/[,;\s]+/).map((e) => e.trim()).filter(Boolean);
  const wrong = emails.find((e) => !isValidEmail(e));
  if (wrong) throw new InputError(`“${wrong}” is not an email address.`);
  await db.transaction(async (tx) => {
    const old = await readSettings(tx);
    const values = { ...input, alertEmails: emails.join(", "), invoiceBankDetails: input.invoiceBankDetails.trim() };
    await tx.update(platformSettings).set({ ...values, updatedAt: new Date() }).where(eq(platformSettings.id, 1));
    await recordPlatformAudit(tx, {
      owner,
      action: "platform.settings_changed",
      summary: "Changed the alert settings",
      oldValue: { alertEmails: old.alertEmails, alertBackups: old.alertBackups, alertRenewals: old.alertRenewals, alertHosting: old.alertHosting, invoiceBankDetails: old.invoiceBankDetails },
      newValue: values,
    });
  });
}
