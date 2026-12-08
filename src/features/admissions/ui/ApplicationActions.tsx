"use client";
// The buttons on an application (Figma A11.d2: "Decline", "Offer a place"). With the plan's
// statuses (owner's choice) they are: Schedule test, Admit, Decline, and Reopen for a
// declined application. Each opens the shared Modal; Figma has no frames for these forms.
import { useActionState, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { Modal } from "@/components/Modal/Modal";
import { Select } from "@/components/Select/Select";
import { useToast } from "@/components/Toast/Toast";
import styles from "@/features/pupils/ui/people.module.css";
import {
  admitApplicationAction,
  declineApplicationAction,
  reopenApplicationAction,
  scheduleTestAction,
  type AdmissionFormState,
} from "../actions";

type Props = {
  id: string;
  name: string;
  status: string;
  testAt: string;
  startDate: string;
  armChoices: { id: string; label: string; ownClass: boolean }[];
  existingPupil: string | null;
  joinsFamily: boolean;
};

type Panel = "test" | "admit" | "decline" | null;

export function ApplicationActions(props: Props) {
  const [panel, setPanel] = useState<Panel>(null);
  const toast = useToast();
  const [reopening, startReopen] = useTransition();
  const close = () => setPanel(null);

  if (props.status === "admitted") return null;
  if (props.status === "declined") {
    return (
      <Button
        variant="secondary"
        disabled={reopening}
        onClick={() =>
          startReopen(async () => {
            const result = await reopenApplicationAction(props.id);
            toast(result.error ? { tone: "danger", title: result.error } : { tone: "success", title: "Application reopened" });
          })
        }
      >
        {reopening ? "Reopening…" : "Reopen"}
      </Button>
    );
  }

  return (
    <>
      <Button variant="secondary" onClick={() => setPanel("decline")}>
        Decline
      </Button>
      <Button variant="secondary" onClick={() => setPanel("test")}>
        {props.status === "test_scheduled" ? "Change test date" : "Schedule test"}
      </Button>
      <Button onClick={() => setPanel("admit")}>Admit</Button>

      <Modal open={panel === "test"} onClose={close} title="Schedule test or interview">
        {panel === "test" && <TestForm {...props} onDone={close} />}
      </Modal>
      <Modal open={panel === "admit"} onClose={close} title={`Admit ${props.name}`}>
        {panel === "admit" && <AdmitForm {...props} onDone={close} />}
      </Modal>
      <Modal open={panel === "decline"} onClose={close} title={`Decline ${props.name}`}>
        {panel === "decline" && <DeclineForm {...props} onDone={close} />}
      </Modal>
    </>
  );
}

// Shows a toast and closes the panel once the server says it worked.
function useDone(state: AdmissionFormState, title: string, onDone: () => void) {
  const toast = useToast();
  useEffect(() => {
    if (state.done) {
      toast({ tone: "success", title });
      onDone();
    }
    // Runs once per finished submit; toast, title and onDone do not change what happens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}

function TestForm({ id, testAt, onDone }: Props & { onDone: () => void }) {
  const [state, action, pending] = useActionState<AdmissionFormState, FormData>(scheduleTestAction, {});
  useDone(state, "Test scheduled", onDone);
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="applicationId" value={id} />
      <Input label="Date and time" name="testAt" type="datetime-local" defaultValue={testAt} required />
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <div className={styles.formActions}>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

function AdmitForm({ id, name, armChoices, startDate, existingPupil, joinsFamily, onDone }: Props & { onDone: () => void }) {
  const [state, action, pending] = useActionState<AdmissionFormState, FormData>(admitApplicationAction, {});
  useDone(state, `${name} admitted`, onDone);
  const own = armChoices.filter((a) => a.ownClass);
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="applicationId" value={id} />
      <p className={styles.cardText}>
        This creates the pupil record with a School ID{joinsFamily ? " and adds the child to the family already on file (same guardian phone)" : " and a new family with its QR card"}.
        Nothing needs typing again.
      </p>
      {existingPupil && (
        <p className={styles.error} role="alert">
          A pupil with the same name and date of birth already exists ({existingPupil}). Admitting will be refused.
        </p>
      )}
      <Select
        label="Class"
        name="classArmId"
        placeholder="Select a class"
        defaultValue={own.length === 1 ? own[0].id : undefined}
        options={armChoices.map((a) => ({ value: a.id, label: a.label }))}
        required
      />
      <Input label="Admission date" name="admissionDate" type="date" defaultValue={startDate} helper="Leave empty for today." />
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <div className={styles.formActions}>
        <Button type="submit" disabled={pending}>{pending ? "Admitting…" : "Admit and create pupil"}</Button>
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

function DeclineForm({ id, onDone }: Props & { onDone: () => void }) {
  const [state, action, pending] = useActionState<AdmissionFormState, FormData>(declineApplicationAction, {});
  useDone(state, "Application declined", onDone);
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="applicationId" value={id} />
      <Input label="Reason (for the school's records)" name="reason" placeholder="No place left in JSS 1" maxLength={500} />
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <div className={styles.formActions}>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Decline application"}</Button>
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
