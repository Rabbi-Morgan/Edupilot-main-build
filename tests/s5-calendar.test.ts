// Calendar (S5): who may do what, approval before parents see an event, who sees which
// event, the CSV and ICS imports, open days for attendance, the "calendar not used" mode,
// audit records, and tenant isolation for calendar_events and open_days.
// Acceptance (plan): import a 2026/27 term calendar file; an unapproved event is invisible
// to a parent.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { auditLog, calendarEvents, classArms, openDays } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import {
  approveEvents,
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  listPending,
  updateEvent,
} from "@/features/calendar/events";
import { parseIcs } from "@/features/calendar/ics";
import { calendarTemplateCsv, checkCalendarImport, runCalendarImport } from "@/features/calendar/import";
import type { EventInput } from "@/features/calendar/input";
import { openDaysBetween, setCalendarUsed, setOpenDay } from "@/features/calendar/open-days";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { createSession } from "@/features/setup/terms";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const NO_ID = "00000000-0000-0000-0000-000000000000";
const WHOLE_SESSION = { from: "2026-09-01", to: "2027-08-31" };

const event = (changes: Partial<EventInput> = {}): EventInput => ({
  title: "PTA meeting",
  type: "school_event",
  startsOn: "2026-12-11",
  endsOn: "",
  startTime: "10:00",
  endTime: "12:00",
  place: "School hall",
  notes: "",
  forStaff: true,
  forParents: true,
  levels: [],
  ...changes,
});

// A 2026/27 first-term calendar as a school would type it into the template.
const TERM_CSV = [
  "title,type,start_date,end_date,start_time,end_time,place,who_sees,levels,notes",
  "First term begins,School event,14/09/2026,,08:00,,School hall,Everyone,,Resumption",
  "Independence Day,Holiday,01/10/2026,,,,,Everyone,,Public holiday",
  "Mid-term break,Holiday,26/10/2026,30/10/2026,,,,Everyone,,",
  "Open day for new families,School event,07/11/2026,,10:00,13:00,,Parents,,",
  "First term exams,Exam or results,30/11/2026,11/12/2026,,,,Everyone,Primary; Junior secondary,",
  "Fee deadline,Fees,14/12/2026,,,,,Parents,,Second term fees",
  "Staff briefing,School event,02/12/2026,,07:30,,Staff room,Staff,,",
  "Sports day,Sport,04/12/2026,,09:00,14:00,Field,Everyone,,",
  "Carol service,School event,32/12/2026,,,,,Everyone,,",
].join("\n");

describe("calendar", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let director: Actor;
  let admin: Actor;
  let office: Actor;
  let teacher: Actor;
  let parent: Actor;
  let otherParent: Actor;
  let otherAdmin: Actor;
  let otherEventId: string;

  const lastAudit = async () =>
    (await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db))[0];
  const titles = (rows: { title: string }[]) => rows.map((r) => r.title).sort();

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s5-cal")).id;
    otherSchool = (await createSchool(t.db, "s5-other")).id;
    director = await actorFor(t.db, await createUser(t.db, school, { email: "head@t.ng", groups: ["director"] }));
    admin = await actorFor(t.db, await createUser(t.db, school, { email: "admin@t.ng", groups: ["administrator"] }));
    office = await actorFor(t.db, await createUser(t.db, school, { email: "office@t.ng", groups: ["administration"] }));
    teacher = await actorFor(t.db, await createUser(t.db, school, { email: "teach@t.ng", groups: ["class_teacher"] }));
    parent = await actorFor(t.db, await createUser(t.db, school, { email: "Parent@T.ng", groups: ["parent"] }));
    otherParent = await actorFor(t.db, await createUser(t.db, school, { email: "nochild@t.ng", groups: ["parent"] }));
    otherAdmin = await actorFor(t.db, await createUser(t.db, otherSchool, { email: "other@t.ng", groups: ["administrator"] }));

    // A 2026/27 session, and a Primary 4 pupil whose guardian signs in as `parent`.
    await createSession(
      admin,
      {
        name: "2026/27",
        terms: [
          { opensOn: "2026-09-14", closesOn: "2026-12-11" },
          { opensOn: "2027-01-04", closesOn: "2027-03-26" },
          { opensOn: "2027-04-26", closesOn: "2027-07-16" },
        ],
      },
      t.db,
    );
    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A"] }, t.db)).id;
    const [arm] = await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, p4)), t.db);
    await createPupil(
      admin,
      {
        firstName: "Amina",
        lastName: "Okafor",
        dateOfBirth: "2017-03-14",
        gender: "female",
        classArmId: arm.id,
        admissionDate: "",
        homeAddress: "",
        guardian: { fullName: "Mrs Adaeze Okafor", relationship: "Mother", phone: "08035550142", email: "parent@t.ng" },
      },
      t.db,
    );
    otherEventId = (await createEvent(otherAdmin, event({ title: "Other school event" }), t.db)).id;
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("permissions are checked on the server", () => {
    const changes: [string, (a: Actor) => Promise<unknown>][] = [
      ["createEvent", (a) => createEvent(a, event(), t.db)],
      ["updateEvent", (a) => updateEvent(a, NO_ID, event(), t.db)],
      ["deleteEvent", (a) => deleteEvent(a, NO_ID, t.db)],
      ["approveEvents", (a) => approveEvents(a, [NO_ID], t.db)],
      ["checkCalendarImport", (a) => checkCalendarImport(a, "term.csv", TERM_CSV, t.db)],
      ["runCalendarImport", (a) => runCalendarImport(a, "term.csv", TERM_CSV, t.db)],
      ["setOpenDay", (a) => setOpenDay(a, "2026-12-01", true, t.db)],
      ["setCalendarUsed", (a) => setCalendarUsed(a, false, t.db)],
      ["getEvent", (a) => getEvent(a, NO_ID, t.db)],
      ["listPending", (a) => listPending(a, t.db)],
    ];
    for (const [name, call] of changes) {
      it(`a Class teacher and a Parent are refused ${name}`, async () => {
        await expect(call(teacher)).rejects.toThrow(ForbiddenError);
        await expect(call(parent)).rejects.toThrow(ForbiddenError);
      });
    }

    it("Administration adds events but cannot approve them or change the open-days mode", async () => {
      await expect(approveEvents(office, [NO_ID], t.db)).rejects.toThrow(ForbiddenError);
      await expect(setCalendarUsed(office, false, t.db)).rejects.toThrow(ForbiddenError);
    });
  });

  describe("adding events and approval", () => {
    let pendingId: string;

    it("Administration's event waits for approval; staff see it, parents do not", async () => {
      const created = await createEvent(office, event(), t.db);
      pendingId = created.id;
      expect(created.approved).toBe(false);
      const entry = await lastAudit();
      expect(entry.action).toBe("event.created");
      expect(entry.actorUserId).toBe(office.userId);
      expect(entry.summary).toContain("waiting for approval");

      expect(titles(await listEvents(teacher, WHOLE_SESSION, t.db))).toContain("PTA meeting");
      expect(titles(await listEvents(parent, WHOLE_SESSION, t.db))).not.toContain("PTA meeting");
      expect((await listPending(director, t.db)).map((e) => e.id)).toEqual([pendingId]);
    });

    it("the Head of School approves it; then parents see it; audited old → new", async () => {
      expect(await approveEvents(director, [pendingId], t.db)).toBe(1);
      const entry = await lastAudit();
      expect(entry.action).toBe("event.approved");
      expect(entry.oldValue).toEqual({ status: "pending" });
      expect(entry.newValue).toEqual({ status: "approved" });
      expect(titles(await listEvents(parent, WHOLE_SESSION, t.db))).toContain("PTA meeting");
      // Approving again changes nothing.
      expect(await approveEvents(director, [pendingId], t.db)).toBe(0);
    });

    it("an edit by Administration sends the event back to pending (and hides it from parents)", async () => {
      const result = await updateEvent(office, pendingId, event({ place: "Main hall" }), t.db);
      expect(result.approved).toBe(false);
      const entry = await lastAudit();
      expect(entry.action).toBe("event.updated");
      expect(entry.oldValue).toEqual({ place: "School hall", status: "approved" });
      expect(entry.newValue).toEqual({ place: "Main hall", status: "pending" });
      expect(titles(await listEvents(parent, WHOLE_SESSION, t.db))).not.toContain("PTA meeting");
      // Saving the same details again writes nothing.
      const before = await lastAudit();
      await updateEvent(office, pendingId, event({ place: "Main hall" }), t.db);
      expect((await lastAudit()).id).toBe(before.id);
    });

    it("an approver's own event and own edits are approved straight away", async () => {
      const created = await createEvent(director, event({ title: "Carol service", startsOn: "2026-12-10", startTime: "", endTime: "" }), t.db);
      expect(created.approved).toBe(true);
      expect((await updateEvent(admin, pendingId, event({ place: "Main hall", notes: "Bring a chair" }), t.db)).approved).toBe(true);
      expect(titles(await listEvents(parent, WHOLE_SESSION, t.db))).toEqual(expect.arrayContaining(["Carol service", "PTA meeting"]));
    });

    it("delete is audited with the old details", async () => {
      const created = await createEvent(admin, event({ title: "Cancelled trip", type: "activity" }), t.db);
      await deleteEvent(admin, created.id, t.db);
      const entry = await lastAudit();
      expect(entry.action).toBe("event.deleted");
      expect(entry.oldValue).toMatchObject({ title: "Cancelled trip", type: "activity" });
      await expect(deleteEvent(admin, created.id, t.db)).rejects.toThrow("no longer exists");
    });

    it("refuses an empty title, a bad type, an end before the start, bad times and nobody to see it", async () => {
      await expect(createEvent(admin, event({ title: " " }), t.db)).rejects.toThrow("title");
      await expect(createEvent(admin, event({ type: "party" }), t.db)).rejects.toThrow("type");
      await expect(createEvent(admin, event({ endsOn: "2026-12-01" }), t.db)).rejects.toThrow("end before");
      await expect(createEvent(admin, event({ startTime: "25:00" }), t.db)).rejects.toThrow("times");
      await expect(createEvent(admin, event({ endTime: "09:00" }), t.db)).rejects.toThrow("after the start");
      await expect(createEvent(admin, event({ forStaff: false, forParents: false }), t.db)).rejects.toThrow("who sees");
      await expect(createEvent(admin, event({ levels: ["nursery"] }), t.db)).rejects.toThrow("levels");
    });
  });

  describe("who sees which approved event", () => {
    beforeAll(async () => {
      await createEvent(admin, event({ title: "Staff only INSET", startsOn: "2027-01-04", forParents: false }), t.db);
      await createEvent(admin, event({ title: "Primary concert", startsOn: "2027-01-08", levels: ["primary"] }), t.db);
      await createEvent(admin, event({ title: "SS3 mock exams", startsOn: "2027-01-11", levels: ["senior_secondary"] }), t.db);
    }, 600_000);

    it("a parent sees events for every level and for their child's level, not staff-only or other levels", async () => {
      const seen = titles(await listEvents(parent, { from: "2027-01-01", to: "2027-01-31" }, t.db));
      expect(seen).toEqual(["Primary concert"]);
    });

    it("a parent with no child at the school sees only events for every level", async () => {
      const seen = titles(await listEvents(otherParent, { from: "2027-01-01", to: "2027-01-31" }, t.db));
      expect(seen).toEqual([]);
    });

    it("staff see every event, whoever it is for", async () => {
      const seen = titles(await listEvents(teacher, { from: "2027-01-01", to: "2027-01-31" }, t.db));
      expect(seen).toEqual(["Primary concert", "SS3 mock exams", "Staff only INSET"]);
    });
  });

  describe("import (acceptance: a 2026/27 term calendar file)", () => {
    it("the template itself is a valid file", async () => {
      const check = await checkCalendarImport(admin, "template.csv", calendarTemplateCsv(), t.db);
      expect(check.problems).toEqual([]);
      // Its "PTA meeting" on 11 Dec is already in the calendar (added above).
      expect(check.readyCount + check.duplicates.length).toBe(8);
    });

    it("check reads every row, reports bad ones with their row number, and saves nothing", async () => {
      const check = await checkCalendarImport(office, "2026-27 first term.csv", TERM_CSV, t.db);
      expect(check.format).toBe("csv");
      expect(check.total).toBe(9);
      expect(check.readyCount).toBe(8);
      // "Sport" is understood as Activity; 32/12/2026 is not a date.
      expect(check.problems).toEqual([{ row: 10, title: "Carol service", problem: "Enter the date of the event." }]);
      expect(check.errorReport).toContain("Carol service");
      expect(check.preview.find((e) => e.title === "Sports day")?.type).toBe("activity");
      expect(check.preview.find((e) => e.title === "First term exams")?.levels).toEqual(["primary", "junior_secondary"]);
      const saved = await withSchool(school, (tx) => tx.select().from(calendarEvents).where(eq(calendarEvents.source, "csv")), t.db);
      expect(saved).toHaveLength(0);
    });

    it("import by Administration: every event pending; a parent sees none of them until approved", async () => {
      const result = await runCalendarImport(office, "2026-27 first term.csv", TERM_CSV, t.db);
      expect(result.imported).toBe(8);
      expect(result.approved).toBe(false);
      const entry = await lastAudit();
      expect(entry.action).toBe("events.imported");
      expect(entry.summary).toContain("Imported 8 events");

      const term = { from: "2026-09-01", to: "2026-12-31" };
      const forParent = titles(await listEvents(parent, term, t.db));
      expect(forParent).not.toContain("Independence Day");
      expect(forParent).not.toContain("Fee deadline");
      expect(titles(await listEvents(teacher, term, t.db))).toContain("Fee deadline");

      // The same file again: everything is already in the calendar.
      const again = await checkCalendarImport(office, "2026-27 first term.csv", TERM_CSV, t.db);
      expect(again.readyCount).toBe(0);
      expect(again.duplicates).toHaveLength(8);

      const imported = await withSchool(school, (tx) => tx.select().from(calendarEvents).where(eq(calendarEvents.source, "csv")), t.db);
      await approveEvents(director, imported.map((e) => e.id), t.db);
      const approved = titles(await listEvents(parent, term, t.db));
      expect(approved).toEqual(expect.arrayContaining(["Independence Day", "Fee deadline", "First term exams", "Mid-term break"]));
      expect(approved).not.toContain("Staff briefing");
    });

    it("an .ics export: folded lines, all-day end dates, categories and repeats", async () => {
      const ics = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "BEGIN:VEVENT",
        "SUMMARY:Christmas break",
        "DTSTART;VALUE=DATE:20261214",
        "DTEND;VALUE=DATE:20270104",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "SUMMARY:Second term begin",
        " s",
        "DTSTART:20270104T080000",
        "DTEND:20270104T090000",
        "LOCATION:School hall\\, main block",
        "CATEGORIES:Event",
        "RRULE:FREQ=YEARLY",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "SUMMARY:No date",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n");
      const parsed = parseIcs(ics);
      expect(parsed.events[0]).toMatchObject({ summary: "Christmas break", startsOn: "2026-12-14", endsOn: "2027-01-03", startTime: "" });
      expect(parsed.events[1]).toMatchObject({
        summary: "Second term begins",
        startTime: "08:00",
        endTime: "09:00",
        location: "School hall, main block",
        repeats: true,
      });
      expect(parsed.problems).toEqual([{ index: 3, title: "No date", problem: "No start date" }]);

      const check = await checkCalendarImport(admin, "google.ics", ics, t.db);
      expect(check.format).toBe("ics");
      expect(check.readyCount).toBe(2);
      expect(check.repeating).toBe(1);
      expect(check.preview.map((e) => e.type)).toEqual(["holiday", "school_event"]);
      const result = await runCalendarImport(admin, "google.ics", ics, t.db);
      expect(result.approved).toBe(true);
      await expect(checkCalendarImport(admin, "notes.ics", "hello", t.db)).rejects.toThrow("not a calendar");
      await expect(checkCalendarImport(admin, "bad.csv", "name,date\nx,y", t.db)).rejects.toThrow("missing these columns");
    });
  });

  describe("open days (for attendance)", () => {
    it("are term weekdays minus approved holidays; a pending holiday does not close the school", async () => {
      // October 2026: 22 weekdays, minus Independence Day (1 Oct) and the mid-term break (26–30 Oct).
      const october = await openDaysBetween(school, "2026-10-01", "2026-10-31", t.db);
      expect(october).toHaveLength(22 - 1 - 5);
      expect(october).not.toContain("2026-10-01");
      expect(october).not.toContain("2026-10-03"); // a Saturday
      // Between terms nothing is open.
      expect(await openDaysBetween(school, "2026-12-14", "2027-01-03", t.db)).toEqual([]);

      await createEvent(office, event({ title: "Strike day", type: "holiday", startsOn: "2026-11-02", startTime: "", endTime: "" }), t.db);
      expect(await openDaysBetween(school, "2026-11-02", "2026-11-02", t.db)).toEqual(["2026-11-02"]);
    });

    it("ticking days by hand is refused while the calendar is used", async () => {
      await expect(setOpenDay(admin, "2026-12-12", true, t.db)).rejects.toThrow("come from the calendar");
    });

    it("calendar not used: days are ticked by hand, each one audited", async () => {
      await setCalendarUsed(admin, false, t.db);
      expect((await lastAudit()).action).toBe("calendar.mode_changed");
      expect(await openDaysBetween(school, "2026-12-01", "2026-12-31", t.db)).toEqual([]);

      await setOpenDay(office, "2026-12-12", true, t.db); // a Saturday school day
      await setOpenDay(office, "2026-12-14", true, t.db);
      await setOpenDay(office, "2026-12-14", false, t.db);
      const entry = await lastAudit();
      expect(entry.action).toBe("open_day.removed");
      expect(entry.newValue).toEqual({ open: false });
      expect(await openDaysBetween(school, "2026-12-01", "2026-12-31", t.db)).toEqual(["2026-12-12"]);

      await setCalendarUsed(admin, true, t.db);
      expect(await openDaysBetween(school, "2026-12-12", "2026-12-12", t.db)).toEqual([]);
    });
  });

  describe("tenant isolation", () => {
    it("calendar_events and open_days: each school sees only its own rows without any filter", async () => {
      const mine = await withSchool(school, (tx) => tx.select().from(calendarEvents), t.db);
      expect(mine.length).toBeGreaterThan(0);
      expect(mine.every((e) => e.schoolId === school)).toBe(true);
      const theirs = await withSchool(otherSchool, (tx) => tx.select().from(calendarEvents), t.db);
      expect(theirs.map((e) => e.title)).toEqual(["Other school event"]);
      const theirDays = await withSchool(otherSchool, (tx) => tx.select().from(openDays), t.db);
      expect(theirDays).toEqual([]);
    });

    it("a school cannot read, change, approve or delete another school's event by id", async () => {
      expect(await getEvent(admin, otherEventId, t.db)).toBeNull();
      await expect(updateEvent(admin, otherEventId, event(), t.db)).rejects.toThrow("no longer exists");
      await expect(deleteEvent(admin, otherEventId, t.db)).rejects.toThrow("no longer exists");
      expect(await approveEvents(admin, [otherEventId], t.db)).toBe(0);
      expect(titles(await listEvents(admin, WHOLE_SESSION, t.db))).not.toContain("Other school event");
      const [still] = await withSchool(otherSchool, (tx) => tx.select().from(calendarEvents).where(eq(calendarEvents.id, otherEventId)), t.db);
      expect(still.title).toBe("Other school event");
    });
  });
});
