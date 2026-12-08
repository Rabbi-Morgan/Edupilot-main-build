"use client";
// New event / edit event (Figma A13.d2, 2057:307): event details, who sees this, and the
// "Coming up" card. Figma's "Repeats" and "Send a notice when saved" are not built (owner's
// choice: start and end dates instead of repeats; notices come with S10).
import { useActionState, useState } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Input } from "@/components/Input/Input";
import { Modal } from "@/components/Modal/Modal";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import type { EventRow } from "../events";
import { LEVELS } from "@/features/setup/levels";
import styles from "@/features/pupils/ui/people.module.css";
import { createEventAction, deleteEventAction, updateEventAction, type CalendarFormState } from "../actions";
import { shortDay } from "../month";
import { EVENT_TYPES, eventType } from "../types";
import own from "./calendar.module.css";

export function EventForm({
  existing,
  comingUp,
  canApprove,
  defaultDate,
}: {
  existing?: EventRow;
  comingUp: EventRow[];
  canApprove: boolean;
  defaultDate: string;
}) {
  const [state, action, pending] = useActionState<CalendarFormState, FormData>(existing ? updateEventAction : createEventAction, {});
  const [deleting, setDeleting] = useState(false);
  const [deleteState, deleteAction, deletePending] = useActionState<CalendarFormState, FormData>(deleteEventAction, {});

  const subtitle = canApprove
    ? "Staff see it at once; parents see it when it is for them."
    : "It goes to the Approval queue. Parents see it once management approves it.";

  return (
    <div className={styles.page}>
      <form action={action} className={styles.page} id="event-form">
        <PageHeader
          title={existing ? existing.title : "New event"}
          subtitle={
            existing ? (
              <>
                {existing.status === "pending" ? <StatusChip tone="warning">Pending approval</StatusChip> : <StatusChip tone="success">Approved</StatusChip>}{" "}
                {canApprove ? "" : "Saving a change sends it back for approval."}
              </>
            ) : (
              subtitle
            )
          }
          actions={
            <>
              <ButtonLink href="/calendar" variant="secondary">
                Cancel
              </ButtonLink>
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : existing ? "Save changes" : "Save event"}
              </Button>
            </>
          }
        />
        {existing && <input type="hidden" name="eventId" value={existing.id} />}
        {state.error && (
          <p className={styles.error} role="alert">
            {state.error}
          </p>
        )}
        <div className={styles.twoColumns}>
          <section className={styles.card} aria-labelledby="details-title">
            <h2 id="details-title" className={styles.cardTitle}>
              Event details
            </h2>
            <div className={styles.fieldGrid}>
              <Input label="Title" name="title" defaultValue={existing?.title} placeholder="PTA meeting" required maxLength={120} />
              <Select
                label="Type"
                name="type"
                defaultValue={existing?.type ?? "school_event"}
                options={EVENT_TYPES.map((t) => ({ value: t.key, label: t.label }))}
                required
              />
              <Input label="Date" name="startsOn" type="date" defaultValue={existing?.startsOn ?? defaultDate} required />
              <Input label="Last day" name="endsOn" type="date" defaultValue={existing?.endsOn} helper="Leave empty for one day." />
              <Input label="Starts at" name="startTime" type="time" defaultValue={existing?.startTime} helper="Leave empty for all day." />
              <Input label="Ends at" name="endTime" type="time" defaultValue={existing?.endTime} />
              <div className={styles.wide}>
                <Input label="Place" name="place" defaultValue={existing?.place} placeholder="School hall" maxLength={120} />
              </div>
              <div className={styles.wide}>
                <label className={own.fieldLabel} htmlFor="event-notes">
                  Notes
                </label>
                <textarea id="event-notes" name="notes" defaultValue={existing?.notes} maxLength={1000} className={own.textarea} />
              </div>
            </div>
            <fieldset className={styles.form}>
              <legend className={own.fieldLabel}>Who sees this</legend>
              <div className={own.checkRow}>
                <Checkbox label="All staff" name="forStaff" defaultChecked={existing?.forStaff ?? true} />
                <Checkbox label="All parents" name="forParents" defaultChecked={existing?.forParents ?? true} />
              </div>
              <p className={styles.muted}>Only some levels? Tick them. None ticked means every level.</p>
              <div className={own.checkRow}>
                {LEVELS.map((l) => (
                  <Checkbox key={l.key} label={l.label} name="levels" value={l.key} defaultChecked={existing?.levels.includes(l.key)} />
                ))}
              </div>
            </fieldset>
          </section>

          <section className={styles.card} aria-labelledby="coming-title">
            <h2 id="coming-title" className={styles.cardTitle}>
              Coming up
            </h2>
            {comingUp.length === 0 ? (
              <p className={styles.muted}>Nothing in the next two months.</p>
            ) : (
              <ul className={own.coming}>
                {comingUp.map((e) => (
                  <li key={e.id} className={own.comingRow}>
                    <StatusChip tone={eventType(e.type).tone}>{shortDay(e.startsOn)}</StatusChip>
                    {e.title}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </form>

      {existing && (
        <>
          <div className={styles.formActions}>
            <Button variant="secondary" onClick={() => setDeleting(true)}>
              Delete event
            </Button>
          </div>
          <Modal
            open={deleting}
            onClose={() => setDeleting(false)}
            title={`Delete ${existing.title}?`}
            actions={
              <>
                <Button variant="secondary" onClick={() => setDeleting(false)}>
                  Keep it
                </Button>
                <Button type="submit" form="delete-event" disabled={deletePending}>
                  {deletePending ? "Deleting…" : "Delete"}
                </Button>
              </>
            }
          >
            <form id="delete-event" action={deleteAction}>
              <input type="hidden" name="eventId" value={existing.id} />
              <p className={styles.cardText}>It disappears from every calendar. The audit log keeps a copy.</p>
              {deleteState.error && (
                <p className={styles.error} role="alert">
                  {deleteState.error}
                </p>
              )}
            </form>
          </Modal>
        </>
      )}
    </div>
  );
}
