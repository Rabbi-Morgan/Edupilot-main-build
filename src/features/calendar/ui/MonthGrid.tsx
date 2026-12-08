// Month view (Figma A13.d1, 2057:74): Monday-first grid, weekends and other-month days
// shaded, today circled, each event as a coloured pill. Pending events (staff only) have a
// dashed outline. People who manage the calendar can click a pill to edit it.
import Link from "next/link";
import type { EventRow } from "../events";
import { longDay, monthWeeks } from "../month";
import { eventType } from "../types";
import styles from "./calendar.module.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function EventPill({ event, canEdit }: { event: EventRow; canEdit: boolean }) {
  const pending = event.status === "pending";
  const className = [styles.pill, styles[event.type], pending && styles.pending].filter(Boolean).join(" ");
  const label = `${event.title}${pending ? " (pending approval)" : ""}`;
  return canEdit ? (
    <Link href={`/calendar/${event.id}`} className={className} title={label}>
      {event.title}
    </Link>
  ) : (
    <span className={className} title={label}>
      {event.title}
    </span>
  );
}

export function MonthGrid({
  month,
  events,
  today,
  canEdit,
}: {
  month: string;
  events: EventRow[];
  today: string;
  canEdit: boolean;
}) {
  const weeks = monthWeeks(month);
  return (
    <div className={`${styles.grid} ${styles.wideOnly}`}>
      {WEEKDAYS.map((d) => (
        <div key={d} className={styles.weekday} aria-hidden="true">
          {d}
        </div>
      ))}
      {weeks.flat().map((day, i) => {
        const weekend = i % 7 >= 5;
        const inMonth = day.startsWith(month);
        const dayEvents = events.filter((e) => e.startsOn <= day && day <= e.endsOn);
        const cls = [styles.day, (weekend || !inMonth) && styles.shaded, !inMonth && styles.otherMonth].filter(Boolean).join(" ");
        return (
          <div key={day} className={cls}>
            <span className={`${styles.dayNumber} ${day === today ? styles.today : ""}`} aria-hidden="true">
              {Number(day.slice(8))}
            </span>
            <span className="visually-hidden">{longDay(day)}</span>
            {dayEvents.map((e) => (
              <EventPill key={e.id} event={e} canEdit={canEdit} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

// Legend chips above the grid (Figma A13.d1).
export function Legend() {
  return (
    <ul className={styles.legend} aria-label="Event types">
      {(["school_event", "exam", "fees", "holiday", "activity"] as const).map((key) => (
        <li key={key} className={`${styles.pill} ${styles[key]}`}>
          {eventType(key).label}
        </li>
      ))}
    </ul>
  );
}
