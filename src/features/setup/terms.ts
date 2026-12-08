// Sessions and terms (Figma A03.2). A session ("2026/27") always has three terms. Each
// term is upcoming → open → closed, in that order, and only one term in the school is
// open at a time (the database refuses a second: index terms_one_open_per_school).
// From S7, closing a term locks score entry.
import { and, asc, eq, ne } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { academicSessions, terms, type TermStatus } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { auditSetup, SetupInputError } from "./shared";

export const TERM_NAMES = ["First term", "Second term", "Third term"] as const;

export function termName(number: number): string {
  return TERM_NAMES[number - 1] ?? `Term ${number}`;
}

// Whole weeks a term spans, counting part weeks (Figma: 14 Sep–18 Dec = 14 weeks).
export function termWeeks(opensOn: string, closesOn: string): number {
  const days = (Date.parse(closesOn) - Date.parse(opensOn)) / 86_400_000 + 1;
  return Math.ceil(days / 7);
}

export type TermRow = {
  id: string;
  number: number;
  name: string;
  opensOn: string;
  closesOn: string;
  weeks: number;
  status: TermStatus;
};

export type SessionRow = {
  id: string;
  name: string;
  status: "upcoming" | "active" | "closed";
  terms: TermRow[];
};

export type DateRange = { opensOn: string; closesOn: string };

// Newest session first, terms in order.
export async function listSessions(actor: Actor, db: Db = getDb()): Promise<SessionRow[]> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const sessionRows = await tx.select().from(academicSessions);
      const termRows = await tx.select().from(terms).orderBy(asc(terms.number));
      const result = sessionRows.map((s) => {
        const own = termRows
          .filter((t) => t.sessionId === s.id)
          .map((t) => ({
            id: t.id,
            number: t.number,
            name: termName(t.number),
            opensOn: t.opensOn,
            closesOn: t.closesOn,
            weeks: termWeeks(t.opensOn, t.closesOn),
            status: t.status,
          }));
        const status: SessionRow["status"] = own.every((t) => t.status === "closed")
          ? "closed"
          : own.every((t) => t.status === "upcoming")
            ? "upcoming"
            : "active";
        return { id: s.id, name: s.name, status, terms: own };
      });
      // Sort by the first term's start date, newest first.
      return result.sort((a, b) => (b.terms[0]?.opensOn ?? "").localeCompare(a.terms[0]?.opensOn ?? ""));
    },
    db,
  );
}

// The open term, for the chip in the top bar ("2026/27 · First term"). Null when none is open.
export async function getCurrentTerm(schoolId: string, db: Db = getDb()) {
  return withSchool(
    schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ id: terms.id, number: terms.number, sessionName: academicSessions.name })
        .from(terms)
        .innerJoin(academicSessions, eq(academicSessions.id, terms.sessionId))
        .where(eq(terms.status, "open"));
      return row ? { id: row.id, label: `${row.sessionName} · ${termName(row.number)}` } : null;
    },
    db,
  );
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function checkRange(range: DateRange, label: string) {
  if (!ISO_DATE.test(range.opensOn) || !ISO_DATE.test(range.closesOn)) {
    throw new SetupInputError(`Enter both dates for the ${label.toLowerCase()}.`);
  }
  if (range.closesOn <= range.opensOn) {
    throw new SetupInputError(`The ${label.toLowerCase()} must close after it opens.`);
  }
}

// Terms may not overlap each other, in this session or any other.
async function checkNoOverlap(tx: TenantTx, range: DateRange, label: string, exceptTermId?: string) {
  const others = await tx
    .select({ opensOn: terms.opensOn, closesOn: terms.closesOn })
    .from(terms)
    .where(exceptTermId ? ne(terms.id, exceptTermId) : undefined);
  const clash = others.some((o) => range.opensOn <= o.closesOn && o.opensOn <= range.closesOn);
  if (clash) throw new SetupInputError(`The ${label.toLowerCase()} overlaps another term.`);
}

export async function createSession(
  actor: Actor,
  input: { name: string; terms: DateRange[] },
  db: Db = getDb(),
): Promise<{ id: string }> {
  assertCan(actor, "school.manage");
  const name = input.name.trim();
  if (!name) throw new SetupInputError("Enter the session name, e.g. 2026/27.");
  if (input.terms.length !== 3) throw new SetupInputError("A session has three terms.");
  input.terms.forEach((range, i) => checkRange(range, TERM_NAMES[i]));
  for (let i = 1; i < 3; i++) {
    if (input.terms[i].opensOn <= input.terms[i - 1].closesOn) {
      throw new SetupInputError(`The ${TERM_NAMES[i].toLowerCase()} must open after the ${TERM_NAMES[i - 1].toLowerCase()} closes.`);
    }
  }

  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [existing] = await tx
        .select({ id: academicSessions.id })
        .from(academicSessions)
        .where(eq(academicSessions.name, name));
      if (existing) throw new SetupInputError(`There is already a ${name} session.`);
      for (const [i, range] of input.terms.entries()) await checkNoOverlap(tx, range, TERM_NAMES[i]);

      const [session] = await tx
        .insert(academicSessions)
        .values({ schoolId: actor.schoolId, name })
        .returning({ id: academicSessions.id });
      await tx.insert(terms).values(
        input.terms.map((range, i) => ({
          schoolId: actor.schoolId,
          sessionId: session.id,
          number: i + 1,
          opensOn: range.opensOn,
          closesOn: range.closesOn,
        })),
      );
      await auditSetup(tx, actor, {
        action: "session.created",
        summary: `Created the ${name} session`,
        recordType: "session",
        recordId: session.id,
        recordLabel: name,
        newValue: { terms: input.terms },
      });
      return session;
    },
    db,
  );
}

async function loadTerm(tx: TenantTx, termId: string) {
  const [row] = await tx
    .select({
      id: terms.id,
      number: terms.number,
      sessionId: terms.sessionId,
      opensOn: terms.opensOn,
      closesOn: terms.closesOn,
      status: terms.status,
      sessionName: academicSessions.name,
    })
    .from(terms)
    .innerJoin(academicSessions, eq(academicSessions.id, terms.sessionId))
    .where(eq(terms.id, termId));
  // RLS hides other schools' terms, so a foreign id is simply "not found".
  if (!row) throw new SetupInputError("That term no longer exists.");
  return { ...row, label: `${row.sessionName} ${termName(row.number).toLowerCase()}` };
}

export async function updateTermDates(
  actor: Actor,
  termId: string,
  range: DateRange,
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "school.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await loadTerm(tx, termId);
      const label = termName(term.number);
      if (term.status === "closed") throw new SetupInputError("A closed term cannot be changed.");
      checkRange(range, label);

      // Keep the session's terms in order.
      const siblings = await tx
        .select({ number: terms.number, opensOn: terms.opensOn, closesOn: terms.closesOn })
        .from(terms)
        .where(and(eq(terms.sessionId, term.sessionId), ne(terms.id, termId)));
      const before = siblings.find((s) => s.number === term.number - 1);
      const after = siblings.find((s) => s.number === term.number + 1);
      if (before && range.opensOn <= before.closesOn) {
        throw new SetupInputError(`The ${label.toLowerCase()} must open after the ${termName(before.number).toLowerCase()} closes.`);
      }
      if (after && range.closesOn >= after.opensOn) {
        throw new SetupInputError(`The ${label.toLowerCase()} must close before the ${termName(after.number).toLowerCase()} opens.`);
      }
      await checkNoOverlap(tx, range, label, termId);

      await tx.update(terms).set(range).where(eq(terms.id, termId));
      await auditSetup(tx, actor, {
        action: "term.dates_changed",
        summary: `Changed the dates of the ${term.label}`,
        recordType: "term",
        recordId: termId,
        recordLabel: term.label,
        oldValue: { opensOn: term.opensOn, closesOn: term.closesOn },
        newValue: range,
      });
    },
    db,
  );
}

export async function openTerm(actor: Actor, termId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await loadTerm(tx, termId);
      if (term.status !== "upcoming") throw new SetupInputError("Only an upcoming term can be opened.");

      const [open] = await tx.select({ id: terms.id }).from(terms).where(eq(terms.status, "open"));
      if (open) throw new SetupInputError("Close the open term first. Only one term can be open.");

      // Terms open in calendar order: every earlier term must already be closed.
      const all = await tx.select({ opensOn: terms.opensOn, status: terms.status }).from(terms);
      if (all.some((t) => t.opensOn < term.opensOn && t.status !== "closed")) {
        throw new SetupInputError("Close the earlier terms first. Terms open in date order.");
      }

      await tx.update(terms).set({ status: "open" }).where(eq(terms.id, termId));
      await auditSetup(tx, actor, {
        action: "term.opened",
        summary: `Opened the ${term.label}`,
        recordType: "term",
        recordId: termId,
        recordLabel: term.label,
        oldValue: { status: "upcoming" },
        newValue: { status: "open" },
      });
    },
    db,
  );
}

export async function closeTerm(actor: Actor, termId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const term = await loadTerm(tx, termId);
      if (term.status !== "open") throw new SetupInputError("Only the open term can be closed.");
      await tx.update(terms).set({ status: "closed", closedAt: new Date() }).where(eq(terms.id, termId));
      await auditSetup(tx, actor, {
        action: "term.closed",
        summary: `Closed the ${term.label}`,
        recordType: "term",
        recordId: termId,
        recordLabel: term.label,
        oldValue: { status: "open" },
        newValue: { status: "closed" },
      });
    },
    db,
  );
}
