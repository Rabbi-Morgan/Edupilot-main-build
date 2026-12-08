"use client";
// The public online application form (plan S4). Figma has no frame for it
// (docs/DESIGN-GAPS.md): it uses the sign-in page layout with the school's name, logo and
// colour, and the same fields as the registrar's form.
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import styles from "@/features/pupils/ui/people.module.css";
import { submitApplicationAction, type AdmissionFormState } from "../actions";
import own from "./admissions.module.css";
import { ApplicationFields } from "./ApplicationFields";

export function PublicApplicationForm({ slug, classes }: { slug: string; classes: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<AdmissionFormState, FormData>(submitApplicationAction, {});
  return (
    <form action={action} className={styles.stack} style={{ gap: 24 }}>
      <input type="hidden" name="slug" value={slug} />
      {/* Hidden from people; a script that fills every field is ignored (docs/DECISIONS.md). */}
      <div className={own.honeypot} aria-hidden="true">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <ApplicationFields classes={classes} forParents />
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send application"}
      </Button>
      <p className={styles.muted}>
        The school uses these details only to consider your application and to contact you about it.
      </p>
    </form>
  );
}
