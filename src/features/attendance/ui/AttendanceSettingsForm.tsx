"use client";
// School setup → Attendance: time zone, late time, end of the school day (owner's choice, S6).
// No Figma frame (docs/DESIGN-GAPS.md); it reuses the setup card and form fields.
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { Select } from "@/components/Select/Select";
import { useToast } from "@/components/Toast/Toast";
import styles from "@/features/setup/ui/setup.module.css";
import { saveAttendanceSettingsAction, type AttendanceFormState } from "../actions";
import type { AttendanceSettings } from "../settings";

export function AttendanceSettingsForm({ settings, timeZones }: { settings: AttendanceSettings; timeZones: string[] }) {
  const toast = useToast();
  const [state, action, pending] = useActionState<AttendanceFormState, FormData>(async (prev, form) => {
    const result = await saveAttendanceSettingsAction(prev, form);
    if (result.done) toast({ tone: "success", title: "Attendance settings saved" });
    return result;
  }, {});

  return (
    <section className={styles.card} aria-labelledby="attendance-settings-title">
      <h2 id="attendance-settings-title" className={styles.cardTitle}>
        School day
      </h2>
      <p className={styles.cardText}>
        A gate scan after the late time shows as Late (still present). A scan-out before the end of the day removes the
        afternoon, so the day counts 0.5. Registers the class teacher has not confirmed by the end of the day are confirmed
        automatically.
      </p>
      <form action={action} className={styles.form}>
        <div className={styles.fieldGrid}>
          <Select label="Time zone" name="timeZone" defaultValue={settings.timeZone} options={timeZones.map((z) => ({ value: z, label: z }))} />
          <Input label="Late after" name="lateAfter" type="time" defaultValue={settings.lateAfter} required />
          <Input label="School day ends at" name="dayEndsAt" type="time" defaultValue={settings.dayEndsAt} required />
        </div>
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
