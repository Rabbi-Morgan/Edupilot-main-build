"use client";
// Add or edit a fee item. Figma A08.4 shows the list only; this form is not designed
// (docs/DESIGN-GAPS.md), so it uses the same fields and layout as the other setup forms.
// The fields follow brief 14.1: name, amount, category, "counts toward the fee block", who it
// applies to, how often it is billed, and the payment plan.
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Input } from "@/components/Input/Input";
import { Select } from "@/components/Select/Select";
import type { FeeItem } from "@/db/schema";
import { LEVELS } from "@/features/setup/levels";
import styles from "@/features/pupils/ui/people.module.css";
import { saveFeeItemAction, type FeeFormState } from "../actions";

type Choice = { value: string; label: string };

type Props = {
  item: FeeItem | null;
  pupilIds: string;
  classes: { id: string; name: string }[];
  appliesTo: Choice[];
  schedules: Choice[];
};

export function FeeItemForm({ item, pupilIds, classes, appliesTo, schedules }: Props) {
  const [state, action, pending] = useActionState<FeeFormState, FormData>(saveFeeItemAction, {});
  const [scope, setScope] = useState<string>(item?.appliesTo ?? "all");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  const targets = new Set(item?.targets ?? []);
  return (
    <form onSubmit={submit} className={`${styles.card} ${styles.form}`}>
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className={styles.fieldGrid}>
        <Input label="Name" name="name" required maxLength={80} defaultValue={item?.name} helper="As parents will see it, e.g. School fees · Primary 4 to 6" />
        <Input label="Category" name="category" maxLength={40} defaultValue={item?.category} helper="e.g. Tuition, Books, Uniform" />
        <Input label="Amount (₦)" name="amount" required inputMode="numeric" defaultValue={item ? String(item.amount) : ""} helper="Whole naira, like 185000" />
        <Select label="Billed" name="schedule" options={schedules} defaultValue={item?.schedule ?? "term"} />
        <Select label="Applies to" name="appliesTo" options={appliesTo} value={scope} onChange={(e) => setScope(e.target.value)} />
        <Select
          label="Status"
          name="status"
          options={[
            { value: "active", label: "Active: billed on new invoices" },
            { value: "draft", label: "Draft: not billed yet" },
          ]}
          defaultValue={item?.status ?? "active"}
        />
      </div>

      {scope === "levels" && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Levels</legend>
          <div className={styles.checkGrid}>
            {LEVELS.map((l) => (
              <Checkbox key={l.key} label={l.label} name="levels" value={l.key} defaultChecked={targets.has(l.key)} />
            ))}
          </div>
        </fieldset>
      )}
      {scope === "classes" && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Classes</legend>
          <div className={styles.checkGrid}>
            {classes.map((c) => (
              <Checkbox key={c.id} label={c.name} name="classIds" value={c.id} defaultChecked={targets.has(c.id)} />
            ))}
          </div>
        </fieldset>
      )}
      {scope === "pupils" && (
        <Input label="School IDs" name="pupilIds" defaultValue={pupilIds} helper="The pupils who take this item, separated by commas or spaces, e.g. WIS/2026/0413" />
      )}

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Rules</legend>
        <div className={styles.stack}>
          <Checkbox
            label="Counts toward the fee block (school fees only): unpaid, it hides results from parents"
            name="blocksAccess"
            defaultChecked={item?.blocksAccess ?? false}
          />
          <Checkbox label="Payment plan: instalments allowed" name="allowInstalments" defaultChecked={item?.allowInstalments ?? false} />
        </div>
      </fieldset>

      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={styles.formActions}>
        <ButtonLink href="/fees/items" variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : item ? "Save changes" : "Add fee item"}
        </Button>
      </div>
    </form>
  );
}
