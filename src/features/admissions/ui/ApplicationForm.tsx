"use client";
// Registrar direct entry ("New application") and "Edit details", one form for both.
// Figma A11.d1 has the "New application" button but no form (docs/DESIGN-GAPS.md).
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import styles from "@/features/pupils/ui/people.module.css";
import { createApplicationAction, updateApplicationAction, type AdmissionFormState } from "../actions";
import { ApplicationFields, type ApplicationValues } from "./ApplicationFields";

export function ApplicationForm({
  classes,
  existing,
}: {
  classes: { id: string; name: string }[];
  existing?: ApplicationValues & { id: string; reference: string };
}) {
  const [state, action, pending] = useActionState<AdmissionFormState, FormData>(
    existing ? updateApplicationAction : createApplicationAction,
    {},
  );
  return (
    <form action={action} className={styles.page}>
      <PageHeader
        title={existing ? `Edit ${existing.firstName} ${existing.lastName}` : "New application"}
        subtitle={existing ? existing.reference : "For a family applying at the office. The reference is given when you save."}
        actions={
          <>
            <Link href={existing ? `/admissions/${existing.id}` : "/admissions"} className={styles.personName} style={{ alignSelf: "center" }}>
              Cancel
            </Link>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : existing ? "Save changes" : "Save application"}
            </Button>
          </>
        }
      />
      {existing && <input type="hidden" name="applicationId" value={existing.id} />}
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      {classes.length === 0 && <p className={styles.error}>Add classes under School setup first.</p>}
      <ApplicationFields classes={classes} values={existing} />
    </form>
  );
}
