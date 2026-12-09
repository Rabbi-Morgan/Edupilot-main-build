// /parent/attendance?child= — a child's attendance this term (Figma A09.m5 2050:1272): days
// present of the open days so far, late arrivals, and every day newest first with how it was
// marked. A day with an absence message (S10) says who it was sent to.
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { markLabel, markTone } from "@/features/attendance/marks";
import { requireActor } from "@/features/auth/current-user";
import { mayUsePortal } from "@/features/portal/children";
import { getChildAttendance } from "@/features/portal/pages";
import { ChildPills } from "@/features/portal/ui/ChildPills";
import { NoChildren } from "@/features/portal/ui/NoChildren";
import styles from "@/features/portal/ui/portal.module.css";

export const metadata: Metadata = { title: "Attendance · Edupilot" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

// "Mon 7 Dec"
function dayLabel(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
}

const halves = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default async function ParentAttendancePage({ searchParams }: PageProps<"/parent/attendance">) {
  const actor = await requireActor();
  if (!mayUsePortal(actor)) redirect("/no-access");
  const childId = one((await searchParams).child);
  const data = await getChildAttendance(actor, childId);
  if (childId && !data.child) notFound();
  const child = data.child;

  return (
    <div className={styles.page}>
      <div>
        <h1 className={styles.greeting}>Attendance</h1>
        <p className={styles.lead}>{child ? `${child.name} · ${data.term?.label ?? "No term open"}` : actor.schoolName}</p>
      </div>
      {!child ? (
        <NoChildren />
      ) : (
        <>
          <ChildPills items={data.children} current={child} path="/parent/attendance" />
          {!data.term || !data.summary ? (
            <div className={styles.card}>
              <p className={styles.meta}>No term is open, so there is no attendance to show.</p>
            </div>
          ) : (
            <>
              <div className={styles.tiles}>
                <div className={styles.tile}>
                  <p className={styles.tileLabel}>Present</p>
                  <p className={styles.tileValue}>{halves(data.summary.present)}</p>
                  <p className={styles.tileLabel}>of {data.summary.openDays} school days</p>
                </div>
                <div className={styles.tile}>
                  <p className={styles.tileLabel}>Late</p>
                  <p className={styles.tileValue}>{data.late}</p>
                  <p className={styles.tileLabel}>This term</p>
                </div>
              </div>
              <h2 className={styles.sectionTitle}>School days</h2>
              {data.days.length === 0 ? (
                <p className={styles.empty}>No school days yet this term.</p>
              ) : (
                <ul className={styles.list}>
                  {data.days.map((d) => (
                    <li key={d.day} className={styles.row}>
                      <div>
                        <p className={styles.rowTitle}>{dayLabel(d.day)}</p>
                        <p className={styles.rowMeta}>
                          {d.arrived ? `Arrived ${d.arrived}` : d.state === "absent" && d.noticeTo ? `Notice sent to ${d.noticeTo}` : d.state === "absent" ? "Not at school" : "Marked in class"}
                        </p>
                      </div>
                      {d.late && d.state !== "absent" ? <StatusChip tone="warning">Late</StatusChip> : <StatusChip tone={markTone(d.state)}>{markLabel(d.state)}</StatusChip>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
