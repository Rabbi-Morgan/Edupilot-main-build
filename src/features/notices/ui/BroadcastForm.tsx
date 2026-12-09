"use client";
// New broadcast (Figma A14.d2): who it goes to, how, the title and the message, with the
// preview of how parents see it. "Save draft" and audiences other than parents are not built
// (docs/DESIGN-GAPS.md). Sent at once on "Send now".
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Input } from "@/components/Input/Input";
import type { FormState } from "@/components/ActionForm/ActionForm";
import styles from "@/features/pupils/ui/people.module.css";
import { sendBroadcastAction } from "../actions";
import own from "./notices.module.css";

type Props = {
  schoolName: string;
  levels: { key: string; label: string }[];
  arms: { id: string; label: string }[];
  channels: { key: string; label: string }[];
  titleMax: number;
  bodyMax: number;
};

export function BroadcastForm({ schoolName, levels, arms, channels, titleMax, bodyMax }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(sendBroadcastAction, {});
  const [audience, setAudience] = useState("all");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sms, setSms] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  const smsLength = `${schoolName}: ${title}. ${body}`.length;
  return (
    <form onSubmit={submit} className={own.split}>
      <section className={`${styles.card} ${styles.form}`} aria-labelledby="message-title">
        <h2 id="message-title" className={styles.cardTitle}>
          Message
        </h2>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Send to</legend>
          <div className={own.radioRow}>
            {[
              { value: "all", label: "All parents" },
              { value: "levels", label: "Parents of some levels" },
              { value: "classes", label: "Parents of some classes" },
            ].map((o) => (
              <label key={o.value}>
                <input type="radio" name="audience" value={o.value} checked={audience === o.value} onChange={() => setAudience(o.value)} />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
        {audience === "levels" && (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Levels</legend>
            <div className={styles.checkGrid}>
              {levels.map((l) => (
                <Checkbox key={l.key} label={l.label} name="levels" value={l.key} />
              ))}
            </div>
          </fieldset>
        )}
        {audience === "classes" && (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Classes</legend>
            <div className={styles.checkGrid}>
              {arms.map((a) => (
                <Checkbox key={a.id} label={a.label} name="armIds" value={a.id} />
              ))}
            </div>
          </fieldset>
        )}
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Send by</legend>
          <div className={styles.checkGrid}>
            {channels.map((c) => (
              <Checkbox
                key={c.key}
                label={c.label}
                name="channels"
                value={c.key}
                defaultChecked={c.key === "email"}
                onChange={c.key === "sms" ? (e) => setSms(e.currentTarget.checked) : undefined}
              />
            ))}
          </div>
          {channels.length === 1 && <p className={own.small}>SMS and WhatsApp are off. School setup → Notifications turns them on.</p>}
        </fieldset>
        <Input label="Title" name="title" required maxLength={titleMax} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="PTA meeting on Friday 11 December" />
        <div>
          <label className={own.fieldLabel} htmlFor="broadcast-body">
            Message
          </label>
          <textarea
            id="broadcast-body"
            name="body"
            required
            maxLength={bodyMax}
            className={own.textarea}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <p className={own.count}>
            Plain text, up to {bodyMax} characters. {body.length} used.
            {sms && ` As an SMS this is ${Math.max(1, Math.ceil(smsLength / 153))} part(s) per parent; the school pays per part.`}
          </p>
        </div>
        {state.error && (
          <p className={styles.error} role="alert">
            {state.error}
          </p>
        )}
        <div className={styles.formActions}>
          <ButtonLink href="/notices" variant="secondary">
            Cancel
          </ButtonLink>
          <Button type="submit" disabled={pending}>
            {pending ? "Sending…" : "Send now"}
          </Button>
        </div>
      </section>
      <section className={styles.card} aria-labelledby="preview-title">
        <div>
          <h2 id="preview-title" className={styles.cardTitle}>
            Preview
          </h2>
          <p className={styles.muted}>How parents see it on their phone.</p>
        </div>
        <div className={own.phone}>
          <p className={own.phoneSchool}>{schoolName}</p>
          <p className={own.phoneTitle}>{title || "Title"}</p>
          <p className={own.phoneBody}>{body || "Your message appears here."}</p>
        </div>
      </section>
    </form>
  );
}
