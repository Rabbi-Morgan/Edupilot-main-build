"use client";
// The question form for the practice team (Figma Q07 "New question" / "Edit"). One form for
// all four types: options and letters for choice questions, True or False, or accepted
// answers separated by "|" for fill-in. Maths goes between $ signs, e.g. $\frac{3}{4}$.
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Input } from "@/components/Input/Input";
import { Select } from "@/components/Select/Select";
import { saveQuestionAction } from "../actions";
import { LEVELS, QUESTION_TYPES, type QuestionDraft } from "../rules";
import styles from "./practice.module.css";

type Props = {
  id: string | null;
  formatId: string;
  passageId: string;
  draft: QuestionDraft;
  formats: { value: string; label: string }[];
  passages: { value: string; label: string }[];
};

export function QuestionForm({ id, formatId, passageId, draft, formats, passages }: Props) {
  return (
    <ActionForm action={saveQuestionAction} submitLabel={id ? "Save changes" : "Save for review"} className={styles.form}>
      {id && <input type="hidden" name="id" value={id} />}
      <Select label="Exam" name="formatId" options={formats} defaultValue={formatId} placeholder="Choose an exam" required />
      <Select label="Type" name="type" options={QUESTION_TYPES} defaultValue={draft.type || "single"} required />
      <Input label="Subject" name="subject" defaultValue={draft.subject} placeholder="Mathematics" required />
      <Input label="Topic" name="topic" defaultValue={draft.topic} placeholder="Fractions" required />
      <Select label="Level" name="level" options={LEVELS} defaultValue={draft.level || "medium"} required />
      <Select label="Passage (optional)" name="passageId" options={[{ value: "", label: "No passage" }, ...passages]} defaultValue={passageId} />
      <label className={`${styles.field} ${styles.full}`}>
        Question
        <textarea name="stem" className={styles.textarea} defaultValue={draft.stem} required />
        <span className={styles.muted}>Maths between dollar signs: {"$\\frac{3}{4}$"}, {"$x^2$"}. A real dollar sign is {"\\$"}.</span>
      </label>
      {["a", "b", "c", "d", "e"].map((letter, i) => (
        <Input
          key={letter}
          label={`Option ${letter.toUpperCase()}${letter === "e" ? " (optional)" : ""}`}
          name={`option_${letter}`}
          defaultValue={draft.options[i] ?? ""}
          helper={i === 0 ? "Choice questions only. Leave empty for True / False and fill-in." : undefined}
        />
      ))}
      <Input
        label="Answer"
        name="answer"
        defaultValue={draft.answer}
        helper="Choice: a letter (C) or letters (A,C). True / False: True or False. Fill-in: every accepted answer, separated by |"
        required
      />
      <label className={`${styles.field} ${styles.full}`}>
        Why it is correct (shown after answering)
        <textarea name="explanation" className={styles.textarea} defaultValue={draft.explanation} />
      </label>
    </ActionForm>
  );
}
