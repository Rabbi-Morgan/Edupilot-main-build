// Which channels the school sends on. Email always (the platform's account). SMS and WhatsApp
// only when the school has saved its own Termii key and ticked the channel (brief section 12:
// the school pays, through its own provider account). Edited on School setup → Notifications.
import { getDb, type Db } from "@/db/client";
import { messagingChannels, schoolProfiles, type MessageChannel } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { isTime } from "@/features/attendance/clock";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { decryptSecret, encryptSecret } from "./secret";
import { readFeatures } from "@/features/school-features/read";

export type Provider = { sms: boolean; whatsapp: boolean; apiKey: string; senderId: string };

export const CHANNEL_LABELS: Record<MessageChannel, string> = { email: "Email", sms: "SMS", whatsapp: "WhatsApp" };

export async function readProvider(tx: TenantTx): Promise<Provider> {
  const [row] = await tx.select().from(messagingChannels);
  if (!row) return { sms: false, whatsapp: false, apiKey: "", senderId: "" };
  let apiKey = "";
  try {
    apiKey = row.apiKeyEncrypted ? decryptSecret(row.apiKeyEncrypted) : "";
  } catch (error) {
    // A changed SECRETS_KEY makes the saved key unreadable: SMS / WhatsApp stop until re-entered.
    console.error("Saved provider key could not be read:", error);
  }
  // "SMS alerts to parents" switched off by the platform owner (Figma P01.8): no SMS goes out.
  const smsAllowed = (await readFeatures(tx)).sms;
  return { sms: row.smsEnabled && smsAllowed, whatsapp: row.whatsappEnabled, apiKey, senderId: row.senderId };
}

// The channels a message can go out on right now.
export function openChannels(provider: Provider): MessageChannel[] {
  const ready = provider.apiKey !== "" && provider.senderId !== "";
  return ["email", ...(ready && provider.sms ? (["sms"] as const) : []), ...(ready && provider.whatsapp ? (["whatsapp"] as const) : [])];
}

export async function availableChannels(schoolId: string, db: Db = getDb()): Promise<MessageChannel[]> {
  return withSchool(schoolId, async (tx) => openChannels(await readProvider(tx)), db);
}

export type DeliverySettings = { sms: boolean; whatsapp: boolean; senderId: string; hasKey: boolean; absenceSendAt: string };

export async function getDeliverySettings(actor: Actor, db: Db = getDb()): Promise<DeliverySettings> {
  assertCan(actor, "school.manage");
  return withSchool(actor.schoolId, (tx) => readDeliverySettings(tx), db);
}

async function readDeliverySettings(tx: TenantTx): Promise<DeliverySettings> {
  const provider = await readProvider(tx);
  const [profile] = await tx.select({ absenceSendAt: schoolProfiles.absenceSendAt }).from(schoolProfiles);
  return {
    sms: provider.sms,
    whatsapp: provider.whatsapp,
    senderId: provider.senderId,
    hasKey: provider.apiKey !== "",
    absenceSendAt: profile?.absenceSendAt ?? "10:30",
  };
}

export type DeliveryInput = { sms: boolean; whatsapp: boolean; senderId: string; apiKey: string; absenceSendAt: string };

// A blank key keeps the saved one. The key itself never goes into the audit log.
export async function saveDeliverySettings(actor: Actor, input: DeliveryInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  const senderId = input.senderId.trim();
  const apiKey = input.apiKey.trim();
  const absenceSendAt = input.absenceSendAt.trim();
  if (!isTime(absenceSendAt)) throw new InputError("Enter the absence message time like 10:30.");
  if (senderId && !/^[A-Za-z0-9 ]{3,11}$/.test(senderId)) throw new InputError("The sender ID is 3 to 11 letters or numbers, as registered with Termii.");

  await withSchool(
    actor.schoolId,
    async (tx) => {
      const before = await readDeliverySettings(tx);
      const hasKey = before.hasKey || apiKey !== "";
      if ((input.sms || input.whatsapp) && (!hasKey || !senderId)) {
        throw new InputError("To turn on SMS or WhatsApp, enter the school's Termii API key and sender ID.");
      }
      const values = {
        smsEnabled: input.sms,
        whatsappEnabled: input.whatsapp,
        senderId,
        updatedBy: actor.userId,
        updatedAt: new Date(),
        ...(apiKey ? { apiKeyEncrypted: encryptSecret(apiKey) } : {}),
      };
      await tx
        .insert(messagingChannels)
        .values({ schoolId: actor.schoolId, ...values })
        .onConflictDoUpdate({ target: messagingChannels.schoolId, set: values });
      await tx.update(schoolProfiles).set({ absenceSendAt, updatedAt: new Date() });
      const after = { sms: input.sms, whatsapp: input.whatsapp, senderId, hasKey, absenceSendAt };
      await auditAs(tx, actor, {
        action: "messaging.settings_changed",
        summary: apiKey ? "Changed the message settings and the provider key" : "Changed the message settings",
        recordType: "notification",
        recordLabel: "Delivery settings",
        oldValue: before,
        newValue: after,
      });
    },
    db,
  );
}
