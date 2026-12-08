"use client";
// One on/off switch on the Notifications page. Saved straight away, like the permissions
// matrix: the tick moves at once and goes back if the server refuses.
import { useOptimistic, useState, useTransition } from "react";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { setNotificationAction } from "../actions";
import styles from "./setup.module.css";

export function NotificationSwitch({ type, label, enabled }: { type: string; label: string; enabled: boolean }) {
  const [on, setOn] = useOptimistic(enabled);
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();

  return (
    <div>
      <Checkbox
        label={`Send “${label}”`}
        hideLabel
        checked={on}
        onChange={(e) => {
          const next = e.target.checked;
          startTransition(async () => {
            setOn(next);
            const result = await setNotificationAction({ type, enabled: next });
            setError(result.error);
          });
        }}
      />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
