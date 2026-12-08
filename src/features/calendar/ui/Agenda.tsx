// Agenda (Figma A13.m1, 2057:462): one heading per day, a card per event with its type.
// The phone layout of the calendar, and the "Events" list on wide screens.
import Link from "next/link";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import type { EventRow } from "../events";
import { agendaHeading, whenText } from "../month";
import { eventType } from "../types";
import styles from "./calendar.module.css";

export function Agenda({
  events,
  canEdit,
  className = "",
  empty = "No events this month.",
}: {
  events: EventRow[];
  canEdit: boolean;
  className?: string;
  empty?: string;
}) {
  // Grouped by the first day of each event; a multi-day event shows its range.
  const days = [...new Set(events.map((e) => e.startsOn))];
  if (days.length === 0) return <p className={`${styles.eventMeta} ${className}`}>{empty}</p>;
  return (
    <ul className={`${styles.agenda} ${className}`}>
      {days.map((day) => (
        <li key={day}>
          <h3 className={styles.agendaDay}>{agendaHeading(day)}</h3>
          <ul className={styles.agenda}>
            {events
              .filter((e) => e.startsOn === day)
              .map((e) => {
                const body = (
                  <>
                    <span>
                      <p className={styles.eventTitle}>{e.title}</p>
                      <p className={styles.eventMeta}>{[whenText(e), e.place].filter(Boolean).join(" · ")}</p>
                    </span>
                    <span className={styles.chips}>
                      {e.status === "pending" && <StatusChip tone="warning">Pending</StatusChip>}
                      <StatusChip tone={eventType(e.type).tone}>{eventType(e.type).short}</StatusChip>
                    </span>
                  </>
                );
                return (
                  <li key={e.id}>
                    {canEdit ? (
                      <Link href={`/calendar/${e.id}`} className={styles.eventCard}>
                        {body}
                      </Link>
                    ) : (
                      <div className={styles.eventCard}>{body}</div>
                    )}
                  </li>
                );
              })}
          </ul>
        </li>
      ))}
    </ul>
  );
}
