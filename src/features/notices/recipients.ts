// Who a message goes to. Parents are reached through the guardian records of active pupils
// (S3): email if the guardian has one, and their phone for SMS and WhatsApp.
import { desc, eq, inArray } from "drizzle-orm";
import type { MessageChannel } from "@/db/schema";
import { classArms, classes, guardians, pupils } from "@/db/schema";
import type { TenantTx } from "@/db/tenant";
import type { NewMessage } from "./queue";

export type Contact = { guardianId: string; name: string; email: string; phone: string };

// Active pupils, optionally only some levels or class arms, with their family and level.
export async function activePupilsIn(tx: TenantTx, filter: { levels?: string[]; armIds?: string[] } = {}) {
  const rows = await tx
    .select({ id: pupils.id, familyId: pupils.familyId, armId: pupils.classArmId, level: classes.level, firstName: pupils.firstName, lastName: pupils.lastName })
    .from(pupils)
    .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
    .leftJoin(classes, eq(classes.id, classArms.classId))
    .where(eq(pupils.status, "active"));
  return rows.filter(
    (r) =>
      (!filter.levels?.length || (r.level !== null && filter.levels.includes(r.level))) &&
      (!filter.armIds?.length || (r.armId !== null && filter.armIds.includes(r.armId))),
  );
}

async function guardiansOf(tx: TenantTx, familyIds: string[]) {
  if (familyIds.length === 0) return [];
  return tx
    .select({ id: guardians.id, familyId: guardians.familyId, name: guardians.fullName, email: guardians.email, phone: guardians.phone })
    .from(guardians)
    .where(inArray(guardians.familyId, [...new Set(familyIds)]))
    .orderBy(desc(guardians.isPrimary), guardians.createdAt);
}

// The guardian the school contacts first, per family (absence messages: one message per child).
export async function primaryContacts(tx: TenantTx, familyIds: string[]): Promise<Map<string, Contact>> {
  const out = new Map<string, Contact>();
  for (const g of await guardiansOf(tx, familyIds)) {
    if (!out.has(g.familyId)) out.set(g.familyId, { guardianId: g.id, name: g.name, email: g.email, phone: g.phone });
  }
  return out;
}

// Every guardian of these families, once each, with the levels of their children (notices and
// calendar reminders go to all guardians, not only the primary one).
export async function familyContacts(tx: TenantTx, kids: { familyId: string; level: string | null }[]) {
  const levels = new Map<string, Set<string>>();
  for (const k of kids) {
    const set = levels.get(k.familyId) ?? new Set<string>();
    if (k.level) set.add(k.level);
    levels.set(k.familyId, set);
  }
  return (await guardiansOf(tx, kids.map((k) => k.familyId))).map((g) => ({
    contact: { guardianId: g.id, name: g.name, email: g.email, phone: g.phone } as Contact,
    levels: levels.get(g.familyId) ?? new Set<string>(),
  }));
}

// One message per open channel the contact can receive on.
export function messagesFor(
  contact: Contact,
  channels: MessageChannel[],
  content: { subject: string; body: string; html?: string | null; short?: string },
  base: Omit<NewMessage, "channel" | "recipient" | "subject" | "body" | "html" | "dedupeKey"> & { dedupe?: string },
): NewMessage[] {
  const { dedupe, ...rest } = base;
  const out: NewMessage[] = [];
  for (const channel of channels) {
    const recipient = channel === "email" ? contact.email : contact.phone;
    if (!recipient) continue;
    out.push({
      ...rest,
      channel,
      recipient,
      recipientName: contact.name,
      guardianId: contact.guardianId,
      subject: content.subject,
      // SMS and WhatsApp get the short text when there is one.
      body: channel === "email" ? content.body : (content.short ?? content.body),
      html: channel === "email" ? (content.html ?? null) : null,
      dedupeKey: dedupe ? `${dedupe}:${channel}` : null,
    });
  }
  return out;
}

export const firstNameOf = (name: string) => name.split(" ")[0] ?? name;
