"use client";
// "Reset to default" on the Permissions matrix (Figma A04.2). Asks first, because it
// undoes every change the school has made to the matrix.
import { useState, useTransition } from "react";
import { Button } from "@/components/Button/Button";
import { Modal } from "@/components/Modal/Modal";
import { useToast } from "@/components/Toast/Toast";
import { resetPermissionsAction } from "../actions";

export function ResetPermissions() {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const reset = () =>
    startTransition(async () => {
      const result = await resetPermissionsAction();
      setOpen(false);
      toast(
        result.error
          ? { tone: "danger", title: "Not reset", body: result.error }
          : { tone: "success", title: "Permissions reset to default" },
      );
    });

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Reset to default
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Reset permissions to default?"
        actions={
          <>
            <Button variant="danger" onClick={reset} disabled={pending}>
              {pending ? "Resetting…" : "Reset"}
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </>
        }
      >
        Every group goes back to the standard Edupilot permissions. Changes your school made to
        the matrix are undone. The reset is recorded in the audit log.
      </Modal>
    </>
  );
}
