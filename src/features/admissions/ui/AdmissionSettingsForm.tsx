"use client";
// School setup → Online applications: turn the public form on or off and set its intro line.
// No Figma frame (docs/DESIGN-GAPS.md); uses the shared card, Checkbox and Text Field.
import { useActionState, useState } from "react";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Input } from "@/components/Input/Input";
import { useToast } from "@/components/Toast/Toast";
import styles from "@/features/setup/ui/setup.module.css";
import { saveAdmissionSettingsAction, type AdmissionFormState } from "../actions";
import own from "./admissions.module.css";

export function AdmissionSettingsForm({ open, intro, link }: { open: boolean; intro: string; link: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [state, action, pending] = useActionState<AdmissionFormState, FormData>(async (prev, form) => {
    const result = await saveAdmissionSettingsAction(prev, form);
    if (result.done) toast({ tone: "success", title: "Online applications saved" });
    return result;
  }, {});

  return (
    <section className={styles.card} aria-labelledby="online-title">
      <h2 id="online-title" className={styles.cardTitle}>
        Online application form
      </h2>
      <p className={styles.cardText}>
        Families can apply for a place from a link, without signing in. Their applications arrive under Admissions as
        &ldquo;Received&rdquo;.
      </p>
      <form action={action} className={styles.form}>
        <Checkbox label="Take online applications" name="open" defaultChecked={open} />
        <Input
          label="Line at the top of the form"
          name="intro"
          defaultValue={intro}
          placeholder="Applications for September 2027 entry"
          maxLength={200}
        />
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
      <div className={own.linkBox}>
        <span>{link}</span>
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
      <p className={styles.muted}>Share this link on the school website or WhatsApp. It shows &ldquo;not taking applications&rdquo; while the form is off.</p>
    </section>
  );
}
