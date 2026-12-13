// S10 notifications. Plan acceptance: "absent pupil triggers one message before 11 AM; a
// switched-off type sends nothing; a failed send retries and is logged". Also: calendar reminders
// (a week before, and the Sunday list), important notices, SMS through the school's own key
// (stored encrypted), permissions on the server, and tenant isolation for the three new tables.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditLog, broadcasts, classArms, messages, messagingChannels } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { recordGateScan } from "@/features/attendance/gate";
import { createEvent } from "@/features/calendar/events";
import type { EventInput } from "@/features/calendar/input";
import { devOutbox } from "@/features/email/send";
import { absenceDue, absenceStatuses, absenceText, sendAbsenceNotices } from "@/features/notices/absence";
import { listBroadcasts, sendBroadcast, type BroadcastInput } from "@/features/notices/broadcasts";
import { getDeliverySettings, saveDeliverySettings } from "@/features/notices/channels";
import { listMessages, retryMessage } from "@/features/notices/log";
import { deliverDue, retryAt } from "@/features/notices/queue";
import { isSunday, weekBeforeDue } from "@/features/notices/reminders";
import { decryptSecret, encryptSecret } from "@/features/notices/secret";
import { internationalPhone, type Sender } from "@/features/notices/send";
import { runSchoolTick, runTick } from "@/features/notices/tick";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { setNotificationSwitch } from "@/features/setup/notifications";
import { createSession } from "@/features/setup/terms";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

// Lagos is UTC+1. Monday 5 October 2026 is a school day in the first term.
const lagos = (day: string, time: string) => {
  const [h, m] = time.split(":").map(Number);
  return new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), h - 1, m));
};
const MONDAY = "2026-10-05";
const TUESDAY = "2026-10-06";
const WEDNESDAY = "2026-10-07";

const failing: Sender = async () => {
  throw new Error("Provider is down");
};
const working: Sender = async () => {};

describe("notice rules (no database)", () => {
  it("absence messages are due from the send time until the school day ends", () => {
    expect(absenceDue({ day: MONDAY, time: "10:29" }, "10:30", "14:00")).toBe(false);
    expect(absenceDue({ day: MONDAY, time: "10:30" }, "10:30", "14:00")).toBe(true);
    expect(absenceDue({ day: MONDAY, time: "14:00" }, "10:30", "14:00")).toBe(false);
  });

  it("retries after 5, 15 and 60 minutes, then gives up", () => {
    const now = new Date("2026-10-05T09:30:00Z");
    expect(retryAt(1, now)?.toISOString()).toBe("2026-10-05T09:35:00.000Z");
    expect(retryAt(2, now)?.toISOString()).toBe("2026-10-05T09:45:00.000Z");
    expect(retryAt(3, now)?.toISOString()).toBe("2026-10-05T10:30:00.000Z");
    expect(retryAt(4, now)).toBeNull();
  });

  it("calendar reminder days", () => {
    expect(isSunday("2026-10-11")).toBe(true);
    expect(isSunday("2026-10-12")).toBe(false);
    expect(weekBeforeDue("2026-10-16", "2026-10-08")).toBe(false);
    expect(weekBeforeDue("2026-10-16", "2026-10-09")).toBe(true);
    expect(weekBeforeDue("2026-10-16", "2026-10-15")).toBe(true);
    expect(weekBeforeDue("2026-10-16", "2026-10-16")).toBe(false);
  });

  it("the absence message is caring and names the child", () => {
    const text = absenceText({ parent: "Mrs Okafor", child: "Bayo Okafor", day: MONDAY, school: "Wakefield" });
    expect(text.subject).toBe("Bayo is not at school today");
    expect(text.body).toContain("We hope all is well");
    expect(text.short.length).toBeLessThanOrEqual(160);
  });

  it("phone numbers for Termii, and provider keys are encrypted", () => {
    expect(internationalPhone("08035550142")).toBe("2348035550142");
    const stored = encryptSecret("TL-secret-key");
    expect(stored).not.toContain("TL-secret-key");
    expect(decryptSecret(stored)).toBe("TL-secret-key");
  });
});

describe("notifications", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor; // Administrator: delivery settings, message log
  let director: Actor;
  let office: Actor; // Administration
  let management: Actor;
  let teacher: Actor;
  let gate: Actor;
  let parent: Actor;
  let otherAdmin: Actor;
  let armA: string;
  const kid: Record<string, string> = {};

  const absenceRows = async (day: string) =>
    (await withSchool(school, (tx) => tx.select().from(messages).where(eq(messages.type, "absence")), t.db)).filter((m) => m.dedupeKey?.includes(`:${day}:`));
  const event = (changes: Partial<EventInput> = {}): EventInput => ({
    title: "Inter-house sports",
    type: "activity",
    startsOn: "2026-10-16",
    endsOn: "",
    startTime: "09:00",
    endTime: "",
    place: "Sports field",
    notes: "",
    forStaff: true,
    forParents: true,
    levels: [],
    ...changes,
  });
  const NOTICE: BroadcastInput = { title: "PTA meeting", body: "The PTA meets on Friday at 10:00 in the hall.", audience: "all", levels: [], armIds: [], channels: ["email"] };

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s10-notices")).id;
    otherSchool = (await createSchool(t.db, "s10-other")).id;
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    director = await make("head@t.ng", ["director"]);
    office = await make("office@t.ng", ["administration"]);
    management = await make("mgmt@t.ng", ["management"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    gate = await make("gate@t.ng", ["gate_staff"]);
    parent = await make("parent@t.ng", ["parent"]);
    otherAdmin = await make("other@t.ng", ["administrator"], otherSchool);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A"] }, t.db)).id;
    armA = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, p4)), t.db))[0].id;

    // Amina and Bayo share a mother (one family). Daniel's father has an email; Esther's mother
    // has a phone only.
    const okafor = { fullName: "Mrs Adaeze Okafor", relationship: "Mother", phone: "08035550142", email: "okafor@example.com" };
    const add = async (firstName: string, lastName: string, guardian: typeof okafor) =>
      (
        await createPupil(
          admin,
          { firstName, lastName, dateOfBirth: "2017-03-14", gender: "female", classArmId: armA, admissionDate: "", homeAddress: "", guardian },
          t.db,
        )
      ).id;
    kid.amina = await add("Amina", "Okafor", okafor);
    kid.bayo = await add("Bayo", "Okafor", okafor);
    kid.daniel = await add("Daniel", "Eze", { fullName: "Mr Eze", relationship: "Father", phone: "08035550999", email: "eze@example.com" });
    kid.esther = await add("Esther", "Bello", { fullName: "Mrs Bello", relationship: "Mother", phone: "08035550777", email: "" });
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("absence messages", () => {
    it("nothing before the send time; one message per absent child once it passes, before 11:00", async () => {
      await recordGateScan(gate, { direction: "in", pupilIds: [kid.amina] }, lagos(MONDAY, "07:50"), t.db);

      const early = await runSchoolTick(school, lagos(MONDAY, "10:00"), t.db);
      expect(early.queued).toBe(0);

      const before = devOutbox().length;
      const due = await runSchoolTick(school, lagos(MONDAY, "10:31"), t.db);
      // Bayo and Daniel have parents with email; Esther's mother has a phone only and SMS is off.
      expect(due.queued).toBe(2);
      expect(due.sent).toBe(2);
      const subjects = devOutbox().slice(0, devOutbox().length - before).map((m) => m.subject);
      expect(subjects.sort()).toEqual(["Bayo is not at school today", "Daniel is not at school today"]);
      const rows = await absenceRows(MONDAY);
      expect(rows.map((r) => r.pupilId).sort()).toEqual([kid.bayo, kid.daniel].sort());
      for (const row of rows) {
        expect(row.status).toBe("sent");
        expect(row.sentAt!.getTime()).toBeLessThan(lagos(MONDAY, "11:00").getTime());
      }

      // Later runs the same day send nothing more.
      const again = await runSchoolTick(school, lagos(MONDAY, "10:45"), t.db);
      expect(again.queued).toBe(0);
      expect(await absenceRows(MONDAY)).toHaveLength(2);
    });

    it("the absentee list shows each child's message", async () => {
      const { on, statuses } = await absenceStatuses(office, MONDAY, [kid.bayo, kid.esther], t.db);
      expect(on).toBe(true);
      expect(statuses.get(kid.bayo)?.status).toBe("sent");
      expect(statuses.get(kid.bayo)?.time).toBe("10:31");
      expect(statuses.has(kid.esther)).toBe(false);
    });

    it("a switched-off type sends nothing", async () => {
      await setNotificationSwitch(admin, { type: "absence", enabled: false }, t.db);
      const result = await runSchoolTick(school, lagos(TUESDAY, "10:31"), t.db);
      expect(result.queued).toBe(0);
      expect(await absenceRows(TUESDAY)).toHaveLength(0);
      await expect(sendAbsenceNotices(office, lagos(TUESDAY, "09:00"), t.db)).rejects.toThrow(InputError);
      await setNotificationSwitch(admin, { type: "absence", enabled: true }, t.db);
    });

    it("a failed send retries and is logged; after the last try it is failed and can be tried again", async () => {
      const first = await runSchoolTick(school, lagos(TUESDAY, "10:35"), t.db, failing);
      expect(first.queued).toBe(3); // Amina is not scanned today either
      expect(first.retrying).toBe(3);
      let rows = await absenceRows(TUESDAY);
      expect(rows.every((r) => r.status === "queued" && r.attempts === 1 && r.lastError === "Provider is down")).toBe(true);

      const log = await listMessages(admin, { tab: "waiting", type: "absence" }, t.db);
      expect(log.rows).toHaveLength(3);
      expect(log.rows.every((r) => r.retrying && r.error === "Provider is down")).toBe(true);

      // Not due again until 5 minutes later.
      expect((await deliverDue(school, lagos(TUESDAY, "10:38"), t.db, working)).sent).toBe(0);
      expect((await deliverDue(school, lagos(TUESDAY, "10:41"), t.db, failing)).retrying).toBe(3); // try 2
      expect((await deliverDue(school, lagos(TUESDAY, "10:57"), t.db, failing)).retrying).toBe(3); // try 3
      expect((await deliverDue(school, lagos(TUESDAY, "11:58"), t.db, failing)).failed).toBe(3); // try 4: give up
      rows = await absenceRows(TUESDAY);
      expect(rows.every((r) => r.status === "failed" && r.attempts === 4)).toBe(true);
      expect((await listMessages(admin, { tab: "failed", type: "" }, t.db)).rows).toHaveLength(3);

      await expect(retryMessage(teacher, rows[0].id, lagos(TUESDAY, "12:00"), t.db)).rejects.toThrow(ForbiddenError);
      await retryMessage(admin, rows[0].id, lagos(TUESDAY, "12:00"), t.db);
      const [retried] = await withSchool(school, (tx) => tx.select().from(messages).where(eq(messages.id, rows[0].id)), t.db);
      expect(retried.status).toBe("sent");
      await expect(retryMessage(admin, rows[0].id, lagos(TUESDAY, "12:01"), t.db)).rejects.toThrow(InputError);
    });

    it("'Send absence notices' sends now, once per child; only people who see absentees may press it", async () => {
      for (const actor of [teacher, gate, parent]) {
        await expect(sendAbsenceNotices(actor, lagos(WEDNESDAY, "09:00"), t.db)).rejects.toThrow(ForbiddenError);
      }
      expect(await sendAbsenceNotices(office, lagos(WEDNESDAY, "09:00"), t.db)).toBe(3);
      expect(await sendAbsenceNotices(director, lagos(WEDNESDAY, "09:05"), t.db)).toBe(0);
      const [entry] = await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "absence_notices.sent")), t.db);
      expect(entry.actorUserId).toBe(office.userId);
      // The automatic run later adds nothing.
      expect((await runSchoolTick(school, lagos(WEDNESDAY, "10:31"), t.db)).queued).toBe(0);
    });
  });

  describe("calendar reminders", () => {
    it("a week before an approved event, once; pending events send nothing", async () => {
      await createEvent(admin, event(), t.db); // the Administrator's events are approved at once
      const pending = await createEvent(office, event({ title: "Carol rehearsal" }), t.db);
      expect(pending.approved).toBe(false);
      await createEvent(admin, event({ title: "JSS trip", levels: ["junior_secondary"] }), t.db); // no JSS families

      expect((await runSchoolTick(school, lagos("2026-10-08", "09:00"), t.db)).queued).toBe(0); // 8 days ahead
      expect((await runSchoolTick(school, lagos("2026-10-09", "07:30"), t.db)).queued).toBe(0); // before 08:00
      const before = devOutbox().length;
      expect((await runSchoolTick(school, lagos("2026-10-09", "08:05"), t.db)).queued).toBe(2); // Okafor and Eze by email
      expect(devOutbox().slice(0, devOutbox().length - before).every((m) => m.subject === "Coming up: Inter-house sports")).toBe(true);
      expect((await runSchoolTick(school, lagos("2026-10-09", "09:00"), t.db)).queued).toBe(0);
    });

    it("the Sunday of the event week brings one message listing that week's events", async () => {
      const before = devOutbox().length;
      expect((await runSchoolTick(school, lagos("2026-10-11", "08:30"), t.db)).queued).toBe(2);
      const sent = devOutbox().slice(0, devOutbox().length - before);
      expect(sent[0].subject).toBe("This week at School s10-notices");
      expect(sent[0].text).toContain("Inter-house sports");
      expect(sent[0].text).not.toContain("Carol rehearsal");
      expect((await runSchoolTick(school, lagos("2026-10-11", "12:00"), t.db)).queued).toBe(0);
    });
  });

  describe("important notices", () => {
    it("Administration and the Director send notices; others cannot", async () => {
      for (const actor of [admin, management, teacher, gate, parent]) {
        await expect(sendBroadcast(actor, NOTICE, lagos(MONDAY, "12:00"), t.db)).rejects.toThrow(ForbiddenError);
      }
      const sent = await sendBroadcast(office, NOTICE, lagos(MONDAY, "12:00"), t.db);
      expect(sent).toMatchObject({ parents: 3, messages: 2 }); // Mrs Bello has no email
      await sendBroadcast(director, { ...NOTICE, title: "JSS only", audience: "levels", levels: ["primary"] }, lagos(MONDAY, "12:05"), t.db);
      const list = await listBroadcasts(admin, t.db);
      expect(list.map((b) => [b.title, b.audience, b.sent])).toEqual([
        ["JSS only", "Primary parents", 2],
        ["PTA meeting", "All parents", 2],
      ]);
      const [entry] = await withSchool(school, (tx) => tx.select().from(auditLog).where(and(eq(auditLog.action, "broadcast.sent"), eq(auditLog.actorUserId, office.userId))), t.db);
      expect(entry.summary).toContain("PTA meeting");
    });

    it("refuses bad input and a switched-off type", async () => {
      await expect(sendBroadcast(office, { ...NOTICE, title: "" }, undefined, t.db)).rejects.toThrow(InputError);
      await expect(sendBroadcast(office, { ...NOTICE, audience: "classes" }, undefined, t.db)).rejects.toThrow("Tick at least one class");
      await expect(sendBroadcast(office, { ...NOTICE, channels: ["sms"] }, undefined, t.db)).rejects.toThrow("Tick at least one way");
      await setNotificationSwitch(admin, { type: "important_notice", enabled: false }, t.db);
      await expect(sendBroadcast(office, NOTICE, undefined, t.db)).rejects.toThrow("switched off");
      await setNotificationSwitch(admin, { type: "important_notice", enabled: true }, t.db);
    });
  });

  describe("SMS through the school's own account", () => {
    it("only setup managers change delivery settings; SMS needs a key; the key is stored encrypted and never logged", async () => {
      const input = { sms: true, whatsapp: false, senderId: "Wakefield", apiKey: "", absenceSendAt: "10:30" };
      for (const actor of [office, teacher]) {
        await expect(saveDeliverySettings(actor, input, t.db)).rejects.toThrow(ForbiddenError);
      }
      await expect(saveDeliverySettings(admin, input, t.db)).rejects.toThrow("Termii API key");
      await expect(saveDeliverySettings(admin, { ...input, apiKey: "TL-test", absenceSendAt: "25:00" }, t.db)).rejects.toThrow(InputError);
      await saveDeliverySettings(admin, { ...input, apiKey: "TL-test-key" }, t.db);
      const [row] = await withSchool(school, (tx) => tx.select().from(messagingChannels), t.db);
      expect(row.apiKeyEncrypted).not.toContain("TL-test-key");
      expect(await getDeliverySettings(admin, t.db)).toMatchObject({ sms: true, hasKey: true, senderId: "Wakefield" });
      const audits = await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "messaging.settings_changed")), t.db);
      expect(JSON.stringify(audits)).not.toContain("TL-test-key");
    });

    it("a notice by SMS reaches the phone-only parent too", async () => {
      const before = devOutbox().length;
      const sent = await sendBroadcast(office, { ...NOTICE, title: "Early closing", channels: ["sms"] }, lagos(MONDAY, "13:00"), t.db);
      expect(sent.messages).toBe(3);
      const out = devOutbox().slice(0, devOutbox().length - before);
      expect(out.map((m) => m.to).sort()).toEqual(["08035550142", "08035550777", "08035550999"]);
      expect(out.every((m) => m.subject.startsWith("[SMS]"))).toBe(true);
    });
  });

  describe("tenant isolation", () => {
    it("another school sees none of this school's messages, notices or channel settings", async () => {
      for (const table of [messages, broadcasts, messagingChannels]) {
        expect(await withSchool(otherSchool, (tx) => tx.select().from(table), t.db)).toEqual([]);
        expect((await withSchool(school, (tx) => tx.select().from(table), t.db)).length).toBeGreaterThan(0);
      }
      expect((await listMessages(otherAdmin, { tab: "all", type: "" }, t.db)).rows).toEqual([]);
      expect(await listBroadcasts(otherAdmin, t.db).catch(() => [])).toEqual([]);
    });

    it("another school cannot write rows for this school, and its run never touches them", async () => {
      await expect(
        withSchool(otherSchool, (tx) => tx.insert(messages).values({ schoolId: school, type: "absence", channel: "email", recipient: "x@example.com", body: "x" }), t.db),
      ).rejects.toThrow();
      await expect(withSchool(otherSchool, (tx) => tx.insert(broadcasts).values({ schoolId: school, title: "x", body: "x", audience: "all", channels: ["email"] }), t.db)).rejects.toThrow();
      const [one] = await withSchool(school, (tx) => tx.select().from(messages).limit(1), t.db);
      await expect(retryMessage(otherAdmin, one.id, undefined, t.db)).rejects.toThrow(InputError);
      const total = await runTick(lagos("2026-10-12", "07:00"), t.db);
      expect(total.errors).toBe(0);
      // Several schools at once, every one reached.
      expect(total.schoolsLeft).toBe(0);
      expect(total.schools).toBeGreaterThanOrEqual(2);
    });

    it("a run past its time budget leaves the rest of the schools for the next run", async () => {
      const total = await runTick(lagos("2026-10-12", "07:05"), t.db, { budgetMs: 0 });
      expect(total.errors).toBe(0);
      expect(total.schoolsLeft).toBe(total.schools);
    });
  });
});
