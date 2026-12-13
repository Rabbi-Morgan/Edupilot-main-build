// The home dashboard for each role (Figma A01 Home, S13). One page for everyone: the four
// tiles follow the person's most senior role (homeKind), and every section below appears only
// when their permissions allow it (owner's choice: combine by permission). Each section is
// loaded by the same service as its full page, so numbers always match those pages.
import { getDb, type Db } from "@/db/client";
import { withSchool } from "@/db/tenant";
import type { ChipTone } from "@/components/StatusChip/StatusChip";
import { schoolNow } from "@/features/attendance/settings";
import { formatDay } from "@/lib/format";
import { naira, nairaShort } from "@/features/fees/money";
import { can, type Actor } from "@/features/permissions/actor";
import { greetingName } from "@/lib/names";
import { feeSummary, type FeeSummary, type LevelRevenue } from "./money";
import { greeting, homeKind, longDate, percentOf, plural, type HomeKind } from "./rules";
import { pupilNumbers, schoolDay, type AbsenteeRow, type SchoolDay } from "./school-day";
import { myTeaching, type Teaching } from "./teaching";
import { waitingItems, type Waiting } from "./waiting";

export type Tile = { label: string; value: string; note: string; tone?: "success" | "danger" | "neutral" };
export type AttentionItem = { key: string; title: string; detail: string; chip: { label: string; tone: ChipTone }; action: { label: string; href: string } };
export type QueueRow = { key: string; item: string; by: string; chip: { label: string; tone: ChipTone }; href: string };
export type ClaimLine = { id: string; pupil: string; className: string; amount: string; reference: string; href: string };

export type Home = {
  kind: HomeKind;
  title: string;
  subtitle: string;
  primary: { label: string; href: string } | null;
  tiles: Tile[];
  attention: AttentionItem[] | null;
  gate: { scanned: number; expected: number; late: number; lateAfter: string; notYet: number } | null;
  // The first HOME_ABSENTEES only; absentTotal is everyone (the full list is /attendance/absentees).
  absentees: AbsenteeRow[] | null;
  absentTotal: number;
  queue: QueueRow[] | null;
  claims: { rows: ClaimLine[]; canConfirm: boolean } | null;
  revenue: LevelRevenue[] | null;
  revenueTerm: string;
  teaching: Teaching | null;
  // Shown for a school day with no term open, so empty numbers are explained.
  notes: string[];
};

// Rows of today's absentees on the home page; a large school can have hundreds.
export const HOME_ABSENTEES = 10;

export async function getHome(actor: Actor, now = new Date(), db: Db = getDb()): Promise<Home> {
  const kind = homeKind(actor);
  const seesDay = can(actor, "attendance.view");
  const [clock, day, pupilsNow, waiting, fees, teaching] = await Promise.all([
    withSchool(actor.schoolId, async (tx) => (await schoolNow(tx, now)).clock, db),
    seesDay ? schoolDay(actor, now, db) : null,
    kind === "director" && can(actor, "pupils.view") ? pupilNumbers(actor, db) : null,
    waitingItems(actor, db),
    feeSummary(actor, now, db),
    myTeaching(actor, now, db),
  ]);

  const name = greetingName(actor.fullName);
  const when = longDate(clock.day);
  const home: Home = {
    kind,
    title: `${greeting(clock.time)}, ${name}`,
    subtitle: `${when} · ${actor.schoolName}`,
    primary: null,
    tiles: [],
    attention: null,
    gate: null,
    absentees: null,
    absentTotal: 0,
    queue: null,
    claims: null,
    revenue: null,
    revenueTerm: fees?.termLabel ?? "",
    teaching,
    notes: [],
  };

  const canConfirm = can(actor, "payments.confirm");
  const claimsWaiting = fees ? fees.claims.length : 0;

  if (kind === "director") {
    home.primary = { label: "Approve results", href: "/results/approval" };
    home.tiles = [
      ...(pupilsNow
        ? [{ label: "Total pupils", value: String(pupilsNow.total), note: pupilsNow.newThisTerm === null ? "Active pupils" : `+${pupilsNow.newThisTerm} this term` }]
        : []),
      ...(day ? [attendanceTile(day)] : []),
      ...(fees?.totals ? [collectedTile(fees)] : []),
      pendingTile(waiting, canConfirm ? claimsWaiting : 0),
    ];
    home.attention = attentionItems(waiting, fees, canConfirm);
    if (day) {
      home.gate = { scanned: day.scanned, expected: day.expected, late: day.late, lateAfter: day.lateAfter, notYet: Math.max(0, day.expected - day.scanned) };
    }
  }

  if (kind === "accountant" && fees) {
    home.primary = { label: "Record payment", href: "/fees" };
    const t = fees.totals;
    home.tiles = [
      { label: "Awaiting confirmation", value: String(claimsWaiting), note: `${nairaShort(fees.claimsTotal)} in transfers` },
      ...(t
        ? [
            { label: "Billed this term", value: nairaShort(t.billed), note: plural(t.invoices, "invoice") },
            collectedTile(fees, "Collected"),
            { label: "Outstanding", value: nairaShort(t.outstanding), note: plural(t.owing, "pupil") },
          ]
        : []),
    ];
    home.revenue = fees.byLevel;
  }

  if (kind === "administrator" || kind === "administration") {
    home.primary =
      kind === "administrator"
        ? { label: "Open attendance", href: "/attendance" }
        : { label: "Send absence notices", href: "/attendance/absentees" };
    home.tiles = day
      ? [
          { label: "Absent today", value: String(day.absent), note: `Of ${day.expected} expected` },
          { label: "Notice not yet sent", value: String(day.noticeNotSent), note: day.noticesOn ? "Families to message" : "Absence messages are switched off" },
        ]
      : [];
    if (waiting.resultsReady) {
      home.tiles.push({ label: "Results submitted", value: String(waiting.resultsReady.length), note: "Waiting for the Director" });
    }
    if (waiting.calendarPending) {
      home.tiles.push({ label: "Calendar drafts", value: String(waiting.calendarPending.length), note: "Waiting for review" });
    }
    if (kind === "administration" && fees) {
      home.tiles.push({ label: "Payments to confirm", value: String(claimsWaiting), note: `${nairaShort(fees.claimsTotal)} in transfers` });
    }
    home.tiles = home.tiles.slice(0, 4);
    home.absentees = day ? day.absentees.slice(0, HOME_ABSENTEES) : null;
    home.absentTotal = day ? day.absentees.length : 0;
    home.queue = queueRows(waiting);
  }

  // The office sees payments waiting (Figma A01 Officer); the Accountant confirms them.
  if ((kind === "accountant" || kind === "administration") && fees) {
    home.claims = {
      canConfirm,
      rows: fees.claims.map((c) => ({
        id: c.id,
        pupil: c.pupilName,
        className: c.className,
        amount: naira(c.claimedAmount),
        reference: c.reference,
        href: `/fees/invoices/${c.invoiceId}`,
      })),
    };
  }

  if (kind === "class_teacher" && teaching) {
    home.subtitle = `${teaching.classArms.map((a) => a.label).join(", ") || "No class of your own"} · ${when}`;
    home.primary = { label: "Take register", href: "/attendance/register" };
    const open = teaching.registers.filter((r) => r.status === "open");
    const due = teaching.sheets.filter((s) => s.status === "not_started" || s.status === "draft");
    const unsent = teaching.absentees.filter((a) => a.notice.label === "Not sent").length;
    home.tiles = [
      { label: "Register to confirm", value: String(open.length), note: registerNote(teaching, open.map((r) => r.label)) },
      { label: "Absent today", value: String(teaching.absentees.length), note: `${unsent} without a caring message` },
      { label: "Scores due", value: String(due.length), note: due.length ? [...new Set(due.map((s) => s.subjectName))].slice(0, 2).join(", ") : "All submitted" },
      { label: "Report cards", value: `${teaching.classesComplete} of ${teaching.classArms.length}`, note: "Classes with every sheet submitted" },
    ];
  }

  if (kind === "subject_teacher" && teaching) {
    home.subtitle = `${teaching.subjectNames.join(", ") || "No subjects yet"} · ${when}`;
    home.primary = { label: "Enter scores", href: "/results" };
    const arms = [...new Set(teaching.sheets.map((s) => s.armLabel))];
    const submitted = teaching.sheets.filter((s) => s.status === "submitted" || s.status === "approved").length;
    const commented = teaching.subjectComments.filter((c) => c.pupils > 0 && c.written >= c.pupils).length;
    home.tiles = [
      { label: "Classes this term", value: String(arms.length), note: arms.join(", ") || "No classes yet" },
      { label: "Scores due", value: String(teaching.sheets.length - submitted), note: teaching.subjectNames.join(", ") },
      { label: "Submitted", value: `${submitted} of ${teaching.sheets.length}`, note: "For approval" },
      { label: "Comments", value: `${commented} of ${teaching.sheets.length}`, note: "Subject comments" },
    ];
  }

  if (teaching && !teaching.term) home.notes.push("No term is open, so there are no score sheets yet.");
  if (day && !day.openDay) home.notes.push(`${formatDay(day.day)} is not a school day.`);
  return home;
}

// Under "Register to confirm": which classes, or why there is nothing to confirm.
function registerNote(teaching: Teaching, open: string[]): string {
  if (open.length) return open.join(", ");
  if (!teaching.openDay) return "Not a school day";
  return teaching.registers.some((r) => r.status === "auto") ? "Day ended; registers closed" : "All confirmed";
}

function attendanceTile(day: SchoolDay): Tile {
  if (!day.openDay) return { label: "Attendance today", value: "–", note: "Not a school day", tone: "neutral" };
  return {
    label: "Attendance today",
    value: percentOf(day.present, day.expected) ?? "–",
    note: `${day.present} present · ${day.absent} absent · ${day.late} late`,
  };
}

// Owner's choice: the share of this term's billed amount, not a target.
function collectedTile(fees: FeeSummary, label = "Fees collected"): Tile {
  const t = fees.totals!;
  const share = percentOf(t.collected, t.billed);
  return { label, value: nairaShort(t.collected), note: share ? `${share} of billed` : "Nothing billed yet" };
}

function pendingTile(waiting: Waiting, claims: number): Tile {
  const results = waiting.resultsReady?.length ?? 0;
  const calendar = waiting.calendarPending?.length ?? 0;
  const admissions = waiting.newApplications ?? 0;
  const parts = [
    results ? plural(results, "result") : "",
    admissions ? plural(admissions, "admission") : "",
    claims ? plural(claims, "payment") : "",
    calendar ? plural(calendar, "calendar event") : "",
  ].filter(Boolean);
  return { label: "Pending approvals", value: String(results + calendar + admissions + claims), note: parts.join(" · ") || "Nothing waiting" };
}

// Figma A01 Director "Needs your attention": one row per decision, newest kinds first.
function attentionItems(waiting: Waiting, fees: FeeSummary | null, canConfirm: boolean): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const r of waiting.resultsReady ?? []) {
    items.push({
      key: `results:${r.armId}`,
      title: `Approve ${r.label} results`,
      detail: `${plural(r.subjects, "score sheet")} submitted${r.classTeacher ? ` · ${r.classTeacher}` : ""}`,
      chip: { label: "Pending", tone: "warning" },
      action: { label: "Review", href: `/results/approval/${r.armId}` },
    });
  }
  if (canConfirm && fees) {
    for (const c of fees.claims) {
      items.push({
        key: `claim:${c.id}`,
        title: "Confirm bank transfer",
        detail: `${naira(c.claimedAmount)} · Ref ${c.reference} · ${c.pupilName}`,
        chip: { label: "Awaiting", tone: "info" },
        action: { label: "Confirm", href: `/fees/invoices/${c.invoiceId}` },
      });
    }
  }
  if (waiting.newApplications) {
    items.push({
      key: "applications",
      title: "Review applications",
      detail: `${plural(waiting.newApplications, "new admission form")}`,
      chip: { label: "New", tone: "brand" },
      action: { label: "Open", href: "/admissions" },
    });
  }
  for (const e of waiting.calendarPending ?? []) {
    items.push({
      key: `event:${e.id}`,
      title: `Approve calendar event: ${e.title}`,
      detail: formatDay(e.startsOn),
      chip: { label: "Draft", tone: "neutral" },
      action: { label: "Review", href: "/calendar/approval" },
    });
  }
  return items;
}

// Figma A01 Administrator / Officer "Approval queue": what waits for the Director, by whom.
function queueRows(waiting: Waiting): QueueRow[] {
  const rows: QueueRow[] = [];
  for (const r of waiting.resultsReady ?? []) {
    rows.push({ key: `results:${r.armId}`, item: `${r.label} results`, by: r.classTeacher || "Class teachers", chip: { label: "Waiting for Director", tone: "warning" }, href: `/results/approval/${r.armId}` });
  }
  for (const e of waiting.calendarPending ?? []) {
    rows.push({ key: `event:${e.id}`, item: e.title, by: "Calendar", chip: { label: "Draft", tone: "neutral" }, href: "/calendar/approval" });
  }
  if (waiting.newApplications) {
    rows.push({ key: "applications", item: plural(waiting.newApplications, "new application"), by: "Admissions", chip: { label: "New", tone: "brand" }, href: "/admissions" });
  }
  return rows;
}
