// /promotion/rules — promotion rules (A10 sidebar "Rules"; no Figma frame, DESIGN-GAPS). Per
// level: pass mark and required subjects (owner's answer). Per class: where it moves to, or
// "Graduate" for the top class. School settings: Administrator and Director edit
// (school.manage); others who see promotion read them.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { levelRuleAction, stepAction } from "@/features/promotion/actions";
import { getPromotionRules } from "@/features/promotion/settings";
import styles from "@/features/promotion/ui/promotion.module.css";
import peopleStyles from "@/features/pupils/ui/people.module.css";
import { levelLabel } from "@/features/setup/levels";

export const metadata: Metadata = { title: "Promotion rules · Edupilot" };

export default async function PromotionRulesPage() {
  const actor = await requireActor();
  if (!can(actor, "promotion.view")) notFound();
  const rules = await getPromotionRules(actor);
  const edits = can(actor, "school.manage");
  const nameOf = new Map(rules.classes.map((c) => [c.id, c.name]));

  return (
    <div className={peopleStyles.page}>
      <PageHeader
        title="Promotion rules"
        subtitle="A pupil is suggested to repeat when the yearly average, or a required subject's yearly average, is below the pass mark. Changes apply when the proposal is next updated."
      />
      <div className={styles.levelGrid}>
        {rules.levels.map((l) => (
          <section key={l.level} className={peopleStyles.card}>
            <h2 className={peopleStyles.cardTitle}>{l.label}</h2>
            {!l.scored ? (
              <p className={peopleStyles.cardText}>Rubric levels have no average, so every pupil needs a decision from the Director.</p>
            ) : edits ? (
              <ActionForm action={levelRuleAction} submitLabel="Save rule" className={styles.rowForm}>
                <input type="hidden" name="level" value={l.level} />
                <Input
                  label="Pass mark (%)"
                  name="passMark"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={l.passMark}
                  helper={l.stored ? undefined : "From the report scheme until you save"}
                />
                <fieldset className={styles.checks}>
                  <legend className={styles.note}>Required subjects</legend>
                  {l.subjects.length === 0 && <span className={styles.note}>No subjects at this level yet.</span>}
                  {l.subjects.map((s) => (
                    <label key={s.id}>
                      <input type="checkbox" name="required" value={s.id} defaultChecked={l.requiredSubjectIds.includes(s.id)} /> {s.name}
                    </label>
                  ))}
                </fieldset>
              </ActionForm>
            ) : (
              <p className={peopleStyles.cardText}>
                Pass mark {l.passMark}%. Required:{" "}
                {l.subjects.filter((s) => l.requiredSubjectIds.includes(s.id)).map((s) => s.name).join(", ") || "none"}.
              </p>
            )}
          </section>
        ))}
      </div>

      <Table
        caption="Where each class moves to"
        columns={[
          { key: "name", header: "Class" },
          { key: "level", header: "Level" },
          { key: "next", header: "Moves to" },
        ]}
        rows={rules.classes}
        rowKey={(c) => c.id}
        render={{
          name: (c) => <strong>{c.name}</strong>,
          level: (c) => levelLabel(c.level),
          next: (c) =>
            edits ? (
              <ActionForm action={stepAction} submitLabel="Save" variant="secondary" className={styles.rowForm}>
                <input type="hidden" name="classId" value={c.id} />
                <Select
                  label={`${c.name} moves to`}
                  name="next"
                  defaultValue={c.graduates ? "graduate" : (c.nextClassId ?? "")}
                  placeholder="Not set"
                  options={[
                    ...rules.classes.filter((o) => o.id !== c.id).map((o) => ({ value: o.id, label: o.name })),
                    { value: "graduate", label: "Graduate (leaves the school)" },
                  ]}
                />
              </ActionForm>
            ) : c.graduates ? (
              "Graduate"
            ) : (
              (nameOf.get(c.nextClassId ?? "") ?? "Not set")
            ),
        }}
        empty="No classes yet."
      />
    </div>
  );
}
