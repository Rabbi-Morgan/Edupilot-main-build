// /attendance/absentees — pupils not at school, or there for half the day (Figma A06.8).
// "Caring message" shows each absent pupil's message (S10); "Send absence notices" sends them now
// instead of waiting for the school's send time. People who can correct attendance get a Correct link.
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { markLabel, markTone } from "@/features/attendance/marks";
import { attendanceDay } from "@/features/attendance/overview";
import { DayPicker } from "@/features/attendance/ui/DayPicker";
import own from "@/features/attendance/ui/attendance.module.css";
import { requirePermission } from "@/features/auth/current-user";
import { absenceStatuses } from "@/features/notices/absence";
import { sendAbsenceNoticesAction } from "@/features/notices/actions";
import { MessageStatus } from "@/features/notices/ui/MessageStatus";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Absentees · Edupilot" };

export default async function AbsenteesPage({ searchParams }: PageProps<"/attendance/absentees">) {
  const actor = await requirePermission("attendance.view");
  const { day } = await searchParams;
  const data = await attendanceDay(actor, typeof day === "string" ? day : null);
  const canCorrect = can(actor, "attendance.correct");
  const absent = data.absentees.filter((p) => p.value === 0).length;
  const messages = await absenceStatuses(actor, data.day, data.absentees.map((p) => p.id));
  const sentCount = [...messages.statuses.values()].filter((m) => m.status === "sent").length;
  return (
    <div className={styles.page}>
      <PageHeader
        title={data.isToday ? "Absentees today" : "Absentees"}
        subtitle={`${formatDay(data.day)}. Pupils not at school, or at school for only half the day.`}
        actions={
          <ButtonLink href={`/attendance/absentees/export?day=${data.day}`} variant="secondary" icon="download" prefetch={false}>
            Export
          </ButtonLink>
        }
      />
      <DayPicker day={data.day} max={data.today} />
      {!data.openDay ? (
        <section className={styles.card}>
          <p className={styles.cardText}>{formatDay(data.day)} is not a school day.</p>
        </section>
      ) : (
        <>
          <div className={own.statRow}>
            <StatCard label="Absent" value={String(absent)} delta={`Of ${data.totals.expected} expected`} deltaTone="neutral" />
            <StatCard label="Half day" value={String(data.absentees.length - absent)} delta="Counts 0.5" deltaTone="neutral" />
            <StatCard label="Messages sent" value={String(sentCount)} delta={messages.on ? "Caring messages to families" : "Absence messages are off"} deltaTone="neutral" />
            <StatCard
              label="Registers confirmed"
              value={`${data.totals.registersConfirmed} of ${data.totals.registers}`}
              delta={data.isToday ? "Until then, a pupil not yet ticked shows as absent" : undefined}
              deltaTone="neutral"
            />
          </div>
          {data.isToday && messages.on && (
            <ActionForm action={sendAbsenceNoticesAction} submitLabel="Send absence notices" pendingLabel="Sending…">
              <p className={styles.muted}>
                Messages also go out by themselves at the school&apos;s send time. Each family gets one message a day on each channel, however often this is pressed.
              </p>
            </ActionForm>
          )}
          {!messages.on && (
            <AlertBanner tone="info" title="Absence messages are switched off">
              Turn on “Absence message” in School setup → Notifications.
            </AlertBanner>
          )}
          <Table
            caption="Absentees"
            columns={[
              { key: "name", header: "Pupil" },
              { key: "className", header: "Class" },
              { key: "state", header: "Mark" },
              { key: "times", header: "Gate" },
              { key: "message", header: "Caring message" },
              ...(canCorrect ? [{ key: "actions" as const, header: "", width: 110 }] : []),
            ]}
            rows={data.absentees}
            rowKey={(p) => p.id}
            render={{
              state: (p) => <StatusChip tone={markTone(p.state)}>{markLabel(p.state)}</StatusChip>,
              times: (p) => [p.arrived && `In ${p.arrived}`, p.left && `Out ${p.left}`].filter(Boolean).join(" · ") || "No scan",
              message: (p) => {
                const m = messages.statuses.get(p.id);
                if (!m) return p.value === 0 ? "Not sent" : "Not needed";
                return <MessageStatus status={m.status} retrying={m.retrying} suffix={m.status === "sent" ? m.time : undefined} />;
              },
              actions: (p) => <Link href={`/attendance/corrections/new?pupil=${p.id}&day=${data.day}`}>Correct</Link>,
            }}
            empty="Everyone is at school."
          />
        </>
      )}
    </div>
  );
}
