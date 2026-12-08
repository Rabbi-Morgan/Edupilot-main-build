"use client";
// "Withdraw" / "Reinstate" on the pupil's page. Withdrawing asks first. Not in Figma
// A05.2 (docs/DESIGN-GAPS.md); Figma's directory shows the Withdrawn status.
import { useState, useTransition } from "react";
import { Button } from "@/components/Button/Button";
import { Modal } from "@/components/Modal/Modal";
import { useToast } from "@/components/Toast/Toast";
import { setPupilStatusAction } from "../actions";
import styles from "./people.module.css";

export function PupilStatusButton({ pupilId, name, withdrawn }: { pupilId: string; name: string; withdrawn: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const change = (status: "active" | "withdrawn") =>
    startTransition(async () => {
      const result = await setPupilStatusAction(pupilId, status);
      setError(result.error);
      if (result.done) {
        setOpen(false);
        toast({ tone: "success", title: status === "withdrawn" ? `${name} withdrawn` : `${name} reinstated` });
      }
    });

  if (withdrawn) {
    return (
      <Button variant="secondary" disabled={pending} onClick={() => change("active")}>
        Reinstate
      </Button>
    );
  }
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Withdraw
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Withdraw ${name}?`}
        actions={
          <>
            <Button variant="danger" disabled={pending} onClick={() => change("withdrawn")}>
              {pending ? "Withdrawing…" : "Withdraw"}
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </>
        }
      >
        <p className={styles.cardText}>
          The record stays, but {name} no longer appears in class lists or on the family card. You can reinstate them later.
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}
