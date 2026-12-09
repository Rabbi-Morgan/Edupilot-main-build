// Per-school on/off switches for every notification type. A type with no row is on:
// schools only store the switches they have turned off or on themselves, and a type
// added later starts switched on everywhere.
import { eq, and } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { notificationSettings } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { isNotificationType, NOTIFICATION_TYPES, type NotificationType } from "./notification-types";
import { auditSetup, SetupInputError } from "./shared";

export async function getNotificationSwitches(actor: Actor, db: Db = getDb()) {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx.select().from(notificationSettings);
      return NOTIFICATION_TYPES.map((t) => ({
        ...t,
        enabled: rows.find((r) => r.type === t.key)?.enabled ?? true,
      }));
    },
    db,
  );
}

// Send this type for this school? (The S10 queue reads all switches at once: notices/queue.ts.)
export async function isNotificationEnabled(
  schoolId: string,
  type: NotificationType,
  db: Db = getDb(),
): Promise<boolean> {
  return withSchool(
    schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ enabled: notificationSettings.enabled })
        .from(notificationSettings)
        .where(eq(notificationSettings.type, type));
      return row?.enabled ?? true;
    },
    db,
  );
}

export async function setNotificationSwitch(
  actor: Actor,
  input: { type: string; enabled: boolean },
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "school.manage");
  if (!isNotificationType(input.type)) throw new SetupInputError("Unknown notification type.");
  const label = NOTIFICATION_TYPES.find((t) => t.key === input.type)!.label;

  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ enabled: notificationSettings.enabled })
        .from(notificationSettings)
        .where(and(eq(notificationSettings.schoolId, actor.schoolId), eq(notificationSettings.type, input.type)));
      const before = row?.enabled ?? true;
      if (before === input.enabled) return;

      await tx
        .insert(notificationSettings)
        .values({ schoolId: actor.schoolId, type: input.type, enabled: input.enabled })
        .onConflictDoUpdate({
          target: [notificationSettings.schoolId, notificationSettings.type],
          set: { enabled: input.enabled, updatedAt: new Date() },
        });
      await auditSetup(tx, actor, {
        action: "notification.switched",
        summary: `Turned ${input.enabled ? "on" : "off"} “${label}”`,
        recordType: "notification",
        recordId: input.type,
        recordLabel: label,
        oldValue: { enabled: before },
        newValue: { enabled: input.enabled },
      });
    },
    db,
  );
}
