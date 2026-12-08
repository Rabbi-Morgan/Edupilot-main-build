"use client";
// School setup → Calendar: does the school use the calendar for its open days, or tick
// them by hand ("calendar not used", plan S5)? No Figma frame (docs/DESIGN-GAPS.md).
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { useToast } from "@/components/Toast/Toast";
import styles from "@/features/setup/ui/setup.module.css";
import { setCalendarUsedAction, type CalendarFormState } from "../actions";

export function CalendarModeForm({ calendarUsed }: { calendarUsed: boolean }) {
  const toast = useToast();
  const [state, action, pending] = useActionState<CalendarFormState, FormData>(async (prev, form) => {
    const result = await setCalendarUsedAction(prev, form);
    if (result.done) toast({ tone: "success", title: "Calendar setting saved" });
    return result;
  }, {});

  return (
    <section className={styles.card} aria-labelledby="calendar-mode-title">
      <h2 id="calendar-mode-title" className={styles.cardTitle}>
        Open days
      </h2>
      <p className={styles.cardText}>
        Attendance is taken on open days. With the calendar, open days are Monday to Friday inside a term, except Holiday
        events. Without it, someone ticks each open day by hand on the <Link href="/calendar/open-days">Open days</Link> page.
      </p>
      <form action={action} className={styles.form}>
        <Checkbox label="Use the calendar for open days" name="calendarUsed" defaultChecked={calendarUsed} />
        {state.error && (
          <p className={styles.error} role="alert">
            {state.error}
          </p>
        )}
        <div className={styles.formActions}>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </section>
  );
}
