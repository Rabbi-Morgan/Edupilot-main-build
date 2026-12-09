// /attendance — the attendance monitor (Figma A06.5 / A06.m5): today's totals, every class with
// its register status, and the latest gate scans. Needs "See attendance and absentees".
// Not built from the frame: "Send absence notices" (S10) and the gate device card (gate devices
// are not part of S6; docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { attendanceDay, type ClassDay } from "@/features/attendance/overview";
import { DayPicker } from "@/features/attendance/ui/DayPicker";
import own from "@/features/attendance/ui/attendance.module.css";
import { requirePermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Attendance · Edupilot" };

const REGISTER: Record<ClassDay["register"], { label: string; tone: "success" | "info" | "warning" }> = {
  confirmed: { label: "Confirmed", tone: "success" },
  // "Auto": the school day ended before the class teacher confirmed (owner's choice, S6).
  auto: { label: "Auto", tone: "info" },
  open: { label: "Open", tone: "warning" },
};

function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

function Bar({ row }: { row: ClassDay }) {
  const value = percent(row.present, row.pupils);
  const tone = value < 80 ? own.barDanger : value < 90 ? own.barWarning : "";
  return (
    <span className={own.bar} role="img" aria-label={`${value}% present`}>
      <span className={`${own.barFill} ${tone}`} style={{ width: `${value}%` }} />
    </span>
  );
}

export default async function AttendanceMonitorPage({ searchParams }: PageProps<"/attendance">) {
  const actor = await requirePermission("attendance.view");
  const { day } = await searchParams;
  const data = await attendanceDay(actor, typeof day === "string" ? day : null);
  const t = data.totals;
  return (
    <div className={styles.page}>
      <PageHeader
        title={data.isToday ? "Attendance today" : "Attendance"}
        subtitle={`${formatDay(data.day)}. Present means at school for at least half the day.`}
        actions={<DayPicker day={data.day} max={data.today} />}
      />
      {!data.openDay ? (
        <section className={styles.card}>
          <p className={styles.cardText}>
            {formatDay(data.day)} is not a school day. Open days come from the calendar (School setup → Calendar).
          </p>
        </section>
      ) : (
        <>
          <div className={own.statRow}>
            <StatCard label="Present" value={String(t.present)} delta={`${percent(t.present, t.expected)}% of ${t.expected}`} />
            <StatCard label="Late" value={String(t.late)} delta={`Arrived after ${data.lateAfter}`} deltaTone="neutral" />
            <StatCard label="Absent" value={String(t.absent)} delta={`${t.halfDay} more for half the day`} deltaTone={t.absent ? "danger" : "neutral"} />
            <StatCard label="Registers confirmed" value={`${t.registersConfirmed} of ${t.registers}`} deltaTone="neutral" />
          </div>
          <div className={own.monitor}>
            <section className={styles.column} aria-labelledby="by-class">
              <h2 id="by-class" className={own.sectionTitle}>
                By class
              </h2>
              <Table
                caption="Attendance by class"
                columns={[
                  { key: "className", header: "Class" },
                  { key: "present", header: "Present", width: 80 },
                  { key: "late", header: "Late", width: 60 },
                  { key: "absent", header: "Absent", width: 70 },
                  { key: "bar", header: "Attendance", width: 100 },
                  { key: "teacher", header: "Teacher" },
                  { key: "register", header: "Register" },
                ]}
                rows={data.classes}
                rowKey={(r) => r.armId}
                render={{
                  bar: (r) => <Bar row={r} />,
                  teacher: (r) => r.teacher || "No class teacher",
                  register: (r) => <StatusChip tone={REGISTER[r.register].tone}>{REGISTER[r.register].label}</StatusChip>,
                }}
                empty="No pupils are in a class yet."
              />
            </section>
            <section className={styles.card} aria-labelledby="gate-feed">
              <div>
                <h2 id="gate-feed" className={styles.cardTitle}>
                  Live gate feed
                </h2>
                <p className={styles.cardText}>Latest scans at the gate.</p>
              </div>
              {data.feed.length === 0 ? (
                <p className={styles.muted}>No gate scans yet.</p>
              ) : (
                <ul className={own.feed}>
                  {data.feed.map((f) => (
                    <li key={f.id} className={own.feedItem}>
                      <span>
                        <p className={own.feedName}>{f.name}</p>
                        <p className={own.feedMeta}>
                          {f.className} · {f.time}
                        </p>
                      </span>
                      <StatusChip tone={f.late ? "warning" : "success"}>{f.late ? "Late" : "On time"}</StatusChip>
                    </li>
                  ))}
                </ul>
              )}
              <Link href={`/attendance/absentees?day=${data.day}`}>See the absentee list</Link>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
