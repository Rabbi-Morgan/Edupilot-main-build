"use client";
// Figma P01.8 Feature switches: turn modules on or off for one school. The school app reads them
// at each page (src/features/school-features/) and hides a module that is off.
import { startTransition, useActionState, useState } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import type { FeatureKey, Features } from "@/features/school-features/rules";
import { saveFeaturesAction, type ConsoleFormState } from "../actions";
import styles from "./console.module.css";

type Props = {
  schoolId: string;
  schoolName: string;
  features: Features;
  list: { key: FeatureKey; label: string; hint: string }[];
  canChange: boolean;
};

export function FeaturesForm({ schoolId, schoolName, features, list, canChange }: Props) {
  const [state, run, pending] = useActionState<ConsoleFormState, FormData>(saveFeaturesAction, {});
  const [on, setOn] = useState<Features>(features);
  return (
    <form
      className={styles.page}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
    >
      <input type="hidden" name="schoolId" value={schoolId} />
      <PageHeader
        title="Feature switches"
        subtitle={`${schoolName} · turn modules on or off for this school`}
        actions={
          canChange && (
            <div className={styles.row}>
              <Button type="button" variant="secondary" onClick={() => setOn(features)}>
                Discard
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : "Save switches"}
              </Button>
            </div>
          )
        }
      />
      {state.error && (
        <AlertBanner tone="danger" title="The switches were not saved">
          {state.error}
        </AlertBanner>
      )}
      {state.message && <AlertBanner tone="success" title={state.message} />}
      <div className={`${styles.card} ${styles.cardBody}`}>
        <h2 className={styles.cardTitle}>Modules</h2>
        <div>
          {list.map((f) => (
            <label key={f.key} className={styles.switchRow}>
              <span className={styles.switchText}>
                <span className={styles.strong}>{f.label}</span>
                <span className={styles.itemLine}>{f.hint}</span>
              </span>
              <span className={styles.switchControl}>
                <input
                  type="checkbox"
                  role="switch"
                  name={f.key}
                  // The label also holds the On / Off chip; the switch is named by the module only.
                  aria-label={f.label}
                  className={styles.switch}
                  checked={on[f.key]}
                  disabled={!canChange}
                  onChange={(e) => setOn({ ...on, [f.key]: e.target.checked })}
                />
                <StatusChip tone={on[f.key] ? "success" : "neutral"}>{on[f.key] ? "On" : "Off"}</StatusChip>
              </span>
            </label>
          ))}
        </div>
      </div>
    </form>
  );
}
