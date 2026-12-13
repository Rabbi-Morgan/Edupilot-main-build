// S24 release log (Figma P04 "Releases", "Release v2.5.0", "Roll back"). Owner's choice: kept by
// hand. The app cannot deploy itself; the deploy happens at the hosting provider, and these
// buttons record it: staged → live → previous. Owner only; every change in the platform audit.
//
// CENTRAL PLATFORM DATA: platform_releases, on the owner connection.
import { desc, eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { platformReleases } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { assertOwnerRole, type Owner } from "./accounts";
import { recordPlatformAudit } from "./audit";

// Figma P04 banner: "Release outside school hours and keep v2.4.1 ready to roll back."
export const RELEASE_STEPS = [
  { key: "backup", label: "A backup finished in the last hour" },
  { key: "hours", label: "Outside school hours (after 18:00 or at the weekend)" },
  { key: "rollback", label: "The live version is ready to roll back to" },
  { key: "notes", label: "Schools told about visible changes" },
] as const;

export async function listReleases(db: Db = getDb()) {
  return db.select().from(platformReleases).orderBy(desc(platformReleases.createdAt)).limit(20);
}

export async function addRelease(owner: Owner, input: { version: string; notes: string }, db: Db = getDb()) {
  assertOwnerRole(owner);
  const version = input.version.trim();
  if (!/^v?\d+\.\d+\.\d+$/.test(version)) throw new InputError("Write the version like v2.5.0.");
  const name = version.startsWith("v") ? version : `v${version}`;
  return db.transaction(async (tx) => {
    const [taken] = await tx.select({ id: platformReleases.id }).from(platformReleases).where(eq(platformReleases.version, name));
    if (taken) throw new InputError(`${name} is already in the log.`);
    const [made] = await tx.insert(platformReleases).values({ version: name, notes: input.notes.trim(), createdBy: owner.fullName }).returning();
    await recordPlatformAudit(tx, { owner, action: "release.added", summary: `Staged ${name}`, newValue: { version: name, notes: made.notes } });
    return made;
  });
}

export async function setReleaseSteps(owner: Owner, releaseId: string, steps: string[], db: Db = getDb()) {
  assertOwnerRole(owner);
  const known = steps.filter((s) => RELEASE_STEPS.some((r) => r.key === s));
  await db.transaction(async (tx) => {
    const [release] = await tx.select().from(platformReleases).where(eq(platformReleases.id, releaseId));
    if (!release) throw new InputError("That release is not in the log.");
    if (release.status !== "staged") throw new InputError("Only a staged release has steps to tick.");
    await tx.update(platformReleases).set({ steps: known }).where(eq(platformReleases.id, releaseId));
    await recordPlatformAudit(tx, { owner, action: "release.steps_changed", summary: `Ticked ${known.length} of ${RELEASE_STEPS.length} release steps for ${release.version}`, oldValue: { steps: release.steps }, newValue: { steps: known } });
  });
}

// "Release": every step ticked; the staged version becomes live, the live one previous.
export async function markReleased(owner: Owner, releaseId: string, now = new Date(), db: Db = getDb()) {
  assertOwnerRole(owner);
  await db.transaction(async (tx) => {
    const [release] = await tx.select().from(platformReleases).where(eq(platformReleases.id, releaseId));
    if (!release) throw new InputError("That release is not in the log.");
    if (release.status !== "staged") throw new InputError(`${release.version} is not staged.`);
    if (release.steps.length < RELEASE_STEPS.length) throw new InputError("Tick every release step first.");
    const [live] = await tx.select().from(platformReleases).where(eq(platformReleases.status, "live"));
    if (live) await tx.update(platformReleases).set({ status: "previous" }).where(eq(platformReleases.id, live.id));
    await tx.update(platformReleases).set({ status: "live", wentLiveAt: now }).where(eq(platformReleases.id, releaseId));
    await recordPlatformAudit(tx, { owner, action: "release.released", summary: `Released ${release.version}${live ? ` (was ${live.version})` : ""}`, oldValue: { live: live?.version ?? null }, newValue: { live: release.version } });
  });
}

// "Roll back": the live version goes back to staged, the latest previous one is live again.
export async function rollBack(owner: Owner, now = new Date(), db: Db = getDb()) {
  assertOwnerRole(owner);
  await db.transaction(async (tx) => {
    const [live] = await tx.select().from(platformReleases).where(eq(platformReleases.status, "live"));
    if (!live) throw new InputError("No release is live.");
    const [previous] = await tx.select().from(platformReleases).where(eq(platformReleases.status, "previous")).orderBy(desc(platformReleases.wentLiveAt)).limit(1);
    if (!previous) throw new InputError("There is no earlier release to roll back to.");
    await tx.update(platformReleases).set({ status: "staged", steps: [] }).where(eq(platformReleases.id, live.id));
    await tx.update(platformReleases).set({ status: "live", wentLiveAt: now }).where(eq(platformReleases.id, previous.id));
    await recordPlatformAudit(tx, { owner, action: "release.rolled_back", summary: `Rolled back from ${live.version} to ${previous.version}`, oldValue: { live: live.version }, newValue: { live: previous.version } });
  });
}
