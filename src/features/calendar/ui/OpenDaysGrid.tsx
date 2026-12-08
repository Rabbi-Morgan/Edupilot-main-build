"use client";
// Open days for one month. With the calendar used, shown read-only (worked out from terms
// and holidays). In "calendar not used" mode, each day is a button that ticks it open or
// closed. No Figma frame (docs/DESIGN-GAPS.md); reuses the month grid look.
import { useOptimistic, useTransition } from "react";
import { useToast } from "@/components/Toast/Toast";
import { setOpenDayAction } from "../actions";
import { longDay, monthWeeks } from "../month";
import styles from "./calendar.module.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function OpenDaysGrid({ month, openDays, editable }: { month: string; openDays: string[]; editable: boolean }) {
  const toast = useToast();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useOptimistic(new Set(openDays), (current, change: { day: string; open: boolean }) => {
    const next = new Set(current);
    if (change.open) next.add(change.day);
    else next.delete(change.day);
    return next;
  });

  function toggle(day: string) {
    const change = { day, open: !open.has(day) };
    startTransition(async () => {
      setOpen(change);
      const result = await setOpenDayAction(change.day, change.open);
      if (result.error) toast({ tone: "danger", title: result.error });
    });
  }

  return (
    <div className={styles.grid}>
      {WEEKDAYS.map((d) => (
        <div key={d} className={styles.weekday} aria-hidden="true">
          {d}
        </div>
      ))}
      {monthWeeks(month)
        .flat()
        .map((day) => {
          const inMonth = day.startsWith(month);
          const isOpen = open.has(day);
          const cls = [editable ? styles.dayButton : styles.day, isOpen ? styles.openDay : !inMonth && styles.shaded]
            .filter(Boolean)
            .join(" ");
          const content = (
            <>
              <span className={styles.dayNumber} aria-hidden="true">
                {Number(day.slice(8))}
              </span>
              {isOpen && <span className={styles.openLabel}>Open</span>}
            </>
          );
          if (!editable || !inMonth) {
            return (
              <div key={day} className={cls}>
                {content}
                <span className="visually-hidden">
                  {longDay(day)}: {isOpen ? "open" : "closed"}
                </span>
              </div>
            );
          }
          return (
            <button
              key={day}
              type="button"
              className={cls}
              aria-pressed={isOpen}
              aria-label={`${longDay(day)}: ${isOpen ? "open, press to close" : "closed, press to open"}`}
              onClick={() => toggle(day)}
            >
              {content}
            </button>
          );
        })}
    </div>
  );
}
