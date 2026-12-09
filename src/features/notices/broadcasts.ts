// Important notices (Figma A14.d2 Broadcast; plan S10 "important notice messages"). One message
// to the parents of the whole school, some levels or some classes, by email and, when the school
// has turned them on, SMS and WhatsApp. Sent at once through the queue, so failures retry and
// every message is in the log. Who: "Send important notices" (Administration, Director).
import { desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { broadcasts, classArms, classes, messages, schools, users, type BroadcastAudience, type MessageChannel } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, can, ForbiddenError, type Actor } from "@/features/permissions/actor";
import { armDisplayName } from "@/features/setup/arm-label";
import { isLevel, LEVELS, levelLabel } from "@/features/setup/levels";
import { InputError } from "@/lib/input-error";
import { CHANNEL_LABELS, openChannels, readProvider } from "./channels";
import { deliverDue, enqueue, typeIsOn } from "./queue";
import { activePupilsIn, familyContacts, messagesFor } from "./recipients";

export const TITLE_MAX = 120;
export const BODY_MAX = 1000;

export function mayOpenNotices(actor: Actor): boolean {
  return can(actor, "notices.send") || can(actor, "messages.view");
}

export async function broadcastForm(actor: Actor, db: Db = getDb()) {
  assertCan(actor, "notices.send");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const arms = await tx
        .select({ id: classArms.id, armName: classArms.name, className: classes.name, level: classes.level })
        .from(classArms)
        .innerJoin(classes, eq(classes.id, classArms.classId))
        .orderBy(classes.name, classArms.name);
      const [school] = await tx.select({ name: schools.name }).from(schools);
      return {
        schoolName: school?.name ?? "",
        on: await typeIsOn(tx, "important_notice"),
        levels: LEVELS.map((l) => ({ key: l.key as string, label: l.label })),
        arms: arms
          .map((a) => ({ id: a.id, label: armDisplayName(a.className, a.armName) }))
          .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true })),
        channels: openChannels(await readProvider(tx)).map((c) => ({ key: c, label: CHANNEL_LABELS[c] })),
      };
    },
    db,
  );
}

export type BroadcastInput = {
  title: string;
  body: string;
  audience: string;
  levels: string[];
  armIds: string[];
  channels: string[];
};

export async function sendBroadcast(actor: Actor, input: BroadcastInput, now: Date = new Date(), db: Db = getDb()) {
  assertCan(actor, "notices.send");
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title) throw new InputError("Enter a title.");
  if (title.length > TITLE_MAX) throw new InputError(`Keep the title under ${TITLE_MAX} characters.`);
  if (!body) throw new InputError("Enter the message.");
  if (body.length > BODY_MAX) throw new InputError(`Keep the message under ${BODY_MAX} characters.`);
  const audience = input.audience as BroadcastAudience;
  if (!["all", "levels", "classes"].includes(audience)) throw new InputError("Choose who to send to.");
  const levels = audience === "levels" ? input.levels.filter(isLevel) : [];
  const armIds = audience === "classes" ? input.armIds : [];
  if (audience === "levels" && levels.length === 0) throw new InputError("Tick at least one level.");
  if (audience === "classes" && armIds.length === 0) throw new InputError("Tick at least one class.");

  const result = await withSchool(
    actor.schoolId,
    async (tx) => {
      if (!(await typeIsOn(tx, "important_notice"))) throw new InputError("Important notices are switched off in School setup → Notifications.");
      const open = openChannels(await readProvider(tx));
      const channels = input.channels.filter((c): c is MessageChannel => open.includes(c as MessageChannel));
      if (channels.length === 0) throw new InputError("Tick at least one way to send it.");
      if (armIds.length) {
        const known = await tx.select({ id: classArms.id }).from(classArms).where(inArray(classArms.id, armIds));
        if (known.length !== new Set(armIds).size) throw new InputError("One of the classes was not found.");
      }
      const kids = await activePupilsIn(tx, { levels, armIds });
      const families = await familyContacts(tx, kids);
      if (families.length === 0) throw new InputError("No parents to send to: those classes have no pupils with guardians.");
      const [school] = await tx.select({ name: schools.name }).from(schools);
      const schoolName = school?.name ?? "";
      const [row] = await tx
        .insert(broadcasts)
        .values({ schoolId: actor.schoolId, title, body, audience, targets: audience === "levels" ? levels : armIds, channels, recipients: families.length, sentBy: actor.userId })
        .returning({ id: broadcasts.id });
      const queued = await enqueue(
        tx,
        actor.schoolId,
        families.flatMap(({ contact }) =>
          messagesFor(
            contact,
            channels,
            { subject: `${schoolName}: ${title}`, body: `${body}\n\n${schoolName}`, short: `${schoolName}: ${title}. ${body}` },
            { type: "important_notice", broadcastId: row.id, createdBy: actor.userId, dedupe: `broadcast:${row.id}:${contact.guardianId}` },
          ),
        ),
      );
      await auditAs(tx, actor, {
        action: "broadcast.sent",
        summary: `Sent the notice “${title}” to ${families.length} parents`,
        recordType: "broadcast",
        recordId: row.id,
        recordLabel: title,
        newValue: { title, audience, targets: audience === "levels" ? levels.map(levelLabel) : armIds, channels, parents: families.length, messages: queued },
      });
      return { id: row.id, parents: families.length, messages: queued };
    },
    db,
  );
  await deliverDue(actor.schoolId, now, db);
  return result;
}

export async function listBroadcasts(actor: Actor, db: Db = getDb()) {
  if (!mayOpenNotices(actor)) throw new ForbiddenError("notices.send");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({ b: broadcasts, sentBy: users.fullName })
        .from(broadcasts)
        .leftJoin(users, eq(users.id, broadcasts.sentBy))
        .orderBy(desc(broadcasts.createdAt))
        .limit(100);
      const ids = rows.map((r) => r.b.id);
      const counts = ids.length
        ? await tx
            .select({ id: messages.broadcastId, status: messages.status, n: sql<number>`count(*)::int` })
            .from(messages)
            .where(inArray(messages.broadcastId, ids))
            .groupBy(messages.broadcastId, messages.status)
        : [];
      const arms = await tx.select({ id: classArms.id, armName: classArms.name, className: classes.name }).from(classArms).innerJoin(classes, eq(classes.id, classArms.classId));
      const armName = new Map(arms.map((a) => [a.id, armDisplayName(a.className, a.armName)]));
      return rows.map(({ b, sentBy }) => {
        const mine = counts.filter((c) => c.id === b.id);
        const n = (status: string) => mine.filter((c) => c.status === status).reduce((s, c) => s + c.n, 0);
        return {
          id: b.id,
          title: b.title,
          body: b.body,
          audience:
            b.audience === "all"
              ? "All parents"
              : b.audience === "levels"
                ? `${b.targets.map(levelLabel).join(", ")} parents`
                : `${b.targets.map((t) => armName.get(t) ?? "Removed class").join(", ")} parents`,
          channels: b.channels.map((c) => CHANNEL_LABELS[c]).join(", "),
          parents: b.recipients,
          sentBy: sentBy ?? "",
          createdAt: b.createdAt,
          sent: n("sent"),
          waiting: n("queued") + n("sending"),
          failed: n("failed"),
          total: mine.reduce((s, c) => s + c.n, 0),
        };
      });
    },
    db,
  );
}
