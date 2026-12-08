"use client";
// Approval (Figma A13 submenu "Approval"; no frame, docs/DESIGN-GAPS.md): events waiting
// for management or the Head of School. Approve one, or tick several and approve together.
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { useToast } from "@/components/Toast/Toast";
import styles from "@/features/pupils/ui/people.module.css";
import { approveEventsAction, type CalendarFormState } from "../actions";
import type { EventRow } from "../events";
import { shortDay, whenText } from "../month";
import { eventType } from "../types";
import own from "./calendar.module.css";

function audience(e: EventRow): string {
  const who = e.forStaff && e.forParents ? "Staff and parents" : e.forParents ? "Parents" : "Staff only";
  return e.levels.length ? `${who} · ${e.levels.length} level${e.levels.length === 1 ? "" : "s"}` : who;
}

export function ApprovalQueue({ events, canApprove }: { events: EventRow[]; canApprove: boolean }) {
  const toast = useToast();
  const [state, action, pending] = useActionState<CalendarFormState, FormData>(async (prev, form) => {
    const result = await approveEventsAction(prev, form);
    if (result.message) toast({ tone: "success", title: result.message });
    return result;
  }, {});

  if (events.length === 0) {
    return (
      <section className={styles.card}>
        <p className={styles.cardText}>Nothing is waiting for approval.</p>
      </section>
    );
  }
  return (
    <form action={action} className={styles.form}>
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <ul className={own.agenda}>
        {events.map((e) => (
          <li key={e.id} className={own.eventCard}>
            <span className={own.checkRow}>
              {canApprove && <Checkbox label={`Select ${e.title}`} hideLabel name="eventId" value={e.id} />}
              <span>
                <Link href={`/calendar/${e.id}`} className={own.eventTitle}>
                  {e.title}
                </Link>
                <p className={own.eventMeta}>
                  {e.endsOn === e.startsOn && `${shortDay(e.startsOn)} · `}{whenText(e)} · {audience(e)}
                </p>
              </span>
            </span>
            <span className={own.chips}>
              <StatusChip tone={eventType(e.type).tone}>{eventType(e.type).short}</StatusChip>
              {canApprove && (
                <Button size="sm" type="submit" name="only" value={e.id} disabled={pending}>
                  Approve
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {canApprove ? (
        <div className={styles.formActions}>
          <Button type="submit" variant="secondary" disabled={pending}>
            {pending ? "Approving…" : "Approve selected"}
          </Button>
        </div>
      ) : (
        <p className={styles.muted}>The Head of School or an Administrator approves these.</p>
      )}
    </form>
  );
}
