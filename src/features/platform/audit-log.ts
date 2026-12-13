// S25 Platform audit (Figma P05 "Console actions", P05.m) and Owner security (P05 side menu).
// Reads platform_audit, which nobody can change (a trigger refuses UPDATE and DELETE), and the
// school Administrators' decisions on support requests (support_grants), so every support
// session is in one place.
//
// CENTRAL PLATFORM DATA on the owner connection. CROSS-SCHOOL ACCESS: support_grants decisions
// (who decided, when, the scope), no school records.
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, like, or, sql, type SQL } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { platformAudit, platformOwners, platformSessions, schools, supportGrants } from "@/db/schema";
import type { Owner } from "./accounts";
import { recordPlatformAudit } from "./audit";
import { scopeLabel } from "./support-rules";

export const AUDIT_DAYS = 30;

export const AUDIT_KINDS = [
  { key: "all", label: "All" },
  { key: "sign-ins", label: "Sign-ins" },
  { key: "licences", label: "Licences" },
  { key: "support", label: "Support access" },
  { key: "exports", label: "Exports" },
  { key: "erasure", label: "Erasure" },
] as const;
export type AuditKind = (typeof AUDIT_KINDS)[number]["key"];

const PREFIX: Record<Exclude<AuditKind, "all">, string> = { "sign-ins": "owner.%", licences: "licence.%", support: "support.%", exports: "export.%", erasure: "erasure.%" };

export type AuditResult = "OK" | "Blocked" | "Waiting" | "Granted" | "Declined";

// Figma P05 Result column.
export function resultOf(action: string): AuditResult {
  if (action === "owner.locked" || action === "owner.sign_in_failed" || action === "export.failed") return "Blocked";
  if (action === "support.requested") return "Waiting";
  if (action === "support.granted") return "Granted";
  if (action === "support.declined") return "Declined";
  return "OK";
}

export type AuditRow = { id: string; at: Date; actor: string; role: string; action: string; summary: string; school: string; result: AuditResult };

async function roles(db: Db): Promise<Map<string, string>> {
  const rows = await db.select({ id: platformOwners.id, role: platformOwners.role }).from(platformOwners);
  return new Map(rows.map((r) => [r.id, r.role === "owner" ? "Owner" : "Support"]));
}

// The newest entries first; `since` limits to the last 30 days on screen, none for the export.
export async function listPlatformAudit(_owner: Owner, filter: { kind?: AuditKind; since?: Date | null }, db: Db = getDb()): Promise<AuditRow[]> {
  const kind = filter.kind ?? "all";
  const where: SQL[] = [];
  if (filter.since) where.push(gte(platformAudit.createdAt, filter.since));
  if (kind !== "all") where.push(like(platformAudit.action, PREFIX[kind]));
  const entries = await db
    .select()
    .from(platformAudit)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(platformAudit.createdAt))
    .limit(filter.since ? 500 : 50_000);
  const roleOf = await roles(db);
  const rows: AuditRow[] = entries.map((e) => ({
    id: e.id,
    at: e.createdAt,
    actor: e.ownerName,
    role: e.ownerId ? (roleOf.get(e.ownerId) ?? "Owner") : "System",
    action: e.action,
    summary: e.summary,
    school: e.schoolName ?? "Platform",
    result: resultOf(e.action),
  }));
  // The school's side of support access: granted or declined by its Administrator.
  if (kind === "all" || kind === "support") {
    const decided = await db
      .select({ g: supportGrants, school: schools.name })
      .from(supportGrants)
      .innerJoin(schools, eq(schools.id, supportGrants.schoolId))
      .where(and(isNotNull(supportGrants.decidedAt), inArray(supportGrants.status, ["granted", "declined"]), filter.since ? gte(supportGrants.decidedAt, filter.since) : undefined))
      .orderBy(desc(supportGrants.decidedAt))
      .limit(filter.since ? 500 : 50_000);
    for (const { g, school } of decided) {
      const granted = g.status === "granted";
      rows.push({
        id: `grant-${g.id}`,
        at: g.decidedAt!,
        actor: g.decidedByName ?? "Administrator",
        role: "School Administrator",
        action: granted ? "support.granted" : "support.declined",
        summary: granted ? `Granted support session, ${scopeLabel(g.scope).toLowerCase()}, ${g.hours} h (asked by ${g.requestedByName})` : `Declined support request from ${g.requestedByName}`,
        school,
        result: granted ? "Granted" : "Declined",
      });
    }
  }
  return rows.sort((a, b) => b.at.getTime() - a.at.getTime());
}

export async function auditCsv(owner: Owner, db: Db = getDb()): Promise<string[][]> {
  const rows = await listPlatformAudit(owner, { kind: "all", since: null }, db);
  await recordPlatformAudit(db, { owner, action: "audit.exported", summary: `Exported the platform audit (${rows.length} entries)` });
  return [["Time", "Actor", "Role", "Action", "Summary", "School", "Result"], ...rows.map((r) => [r.at.toISOString(), r.actor, r.role, r.action, r.summary, r.school, r.result])];
}

// P05 "Owner security": every console account, its two-step state, open sessions and lock.
export async function ownerSecurity(_owner: Owner, now = new Date(), db: Db = getDb()) {
  const owners = await db
    .select({ id: platformOwners.id, fullName: platformOwners.fullName, email: platformOwners.email, role: platformOwners.role, totpEnabledAt: platformOwners.totpEnabledAt, lockedUntil: platformOwners.lockedUntil, hasPassword: sql<boolean>`${platformOwners.passwordHash} is not null`, codesLeft: sql<number>`cardinality(${platformOwners.recoveryCodeHashes})::int` })
    .from(platformOwners)
    .orderBy(asc(platformOwners.fullName));
  const open = await db
    .select({ ownerId: platformSessions.ownerId, n: sql<number>`count(*)::int`, last: sql<Date>`max(${platformSessions.createdAt})` })
    .from(platformSessions)
    .where(and(gt(platformSessions.expiresAt, now), isNotNull(platformSessions.verifiedAt)))
    .groupBy(platformSessions.ownerId);
  const lastSignIn = await db
    .select({ ownerId: platformAudit.ownerId, at: sql<Date>`max(${platformAudit.createdAt})` })
    .from(platformAudit)
    .where(eq(platformAudit.action, "owner.signed_in"))
    .groupBy(platformAudit.ownerId);
  const since = new Date(now.getTime() - AUDIT_DAYS * 86_400_000);
  const events = await db
    .select()
    .from(platformAudit)
    .where(and(gte(platformAudit.createdAt, since), or(like(platformAudit.action, "owner.%"))))
    .orderBy(desc(platformAudit.createdAt))
    .limit(100);
  const openOf = new Map(open.map((o) => [o.ownerId, o]));
  const lastOf = new Map(lastSignIn.map((l) => [l.ownerId, l.at]));
  return {
    owners: owners.map((o) => ({
      ...o,
      sessions: openOf.get(o.id)?.n ?? 0,
      lastSignInAt: lastOf.get(o.id) ? new Date(lastOf.get(o.id)!) : null,
      locked: !!o.lockedUntil && o.lockedUntil > now,
    })),
    events: events.map((e) => ({ id: e.id, at: e.createdAt, actor: e.ownerName, summary: e.summary, result: resultOf(e.action) })),
  };
}
