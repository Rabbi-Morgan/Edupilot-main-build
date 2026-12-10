// /practice/team/questions/[id] — review or edit one question (Figma Q07 "Review", "Edit",
// "Check"): how pupils will see it, its status, pupils' flags and the diagram.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { closeReportsAction, imageAction, setStatusAction } from "@/features/practice/actions";
import { getQuestion } from "@/features/practice/bank";
import { listFormats, listPassages } from "@/features/practice/catalogue";
import { checkQuestion, LETTERS, STATUS_LABEL, answerText } from "@/features/practice/rules";
import { requireEditor } from "@/features/practice/session";
import { MathText } from "@/features/practice/ui/MathText";
import { QuestionForm } from "@/features/practice/ui/QuestionForm";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Question · Edupilot Practice" };

export default async function QuestionPage({ params, searchParams }: PageProps<"/practice/team/questions/[id]">) {
  const user = await requireEditor();
  const { id } = await params;
  const { saved } = await searchParams;
  const question = /^[0-9a-f-]{36}$/i.test(id) ? await getQuestion(user, id) : null;
  if (!question) notFound();
  const [formats, passages] = await Promise.all([listFormats(), listPassages(user)]);
  const checked = checkQuestion(question.draft);
  const passage = passages.find((p) => p.id === question.passageId);

  const statusButton = (status: "live" | "in_review" | "draft", label: string, variant: "primary" | "secondary") => (
    <form action={setStatusAction} className={styles.inlineForm}>
      <input type="hidden" name="id" value={question.id} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" variant={variant}>{label}</Button>
    </form>
  );

  return (
    <div className={styles.page}>
      <PageHeader
        title={`Question #${question.number}`}
        subtitle={`${question.draft.subject} · ${question.draft.topic}`}
        actions={
          <>
            <ButtonLink href="/practice/team/questions" variant="secondary">Back to the bank</ButtonLink>
            {question.status !== "live" && statusButton("live", "Make live", "primary")}
            {question.status === "live" && statusButton("in_review", "Take off live", "secondary")}
            {question.status === "in_review" && statusButton("draft", "Move to drafts", "secondary")}
          </>
        }
      />
      {saved && <AlertBanner tone="success" title="Saved">The question is In review until you make it live.</AlertBanner>}
      {question.duplicateOf && (
        <AlertBanner tone="warning" title={`Possible duplicate of #${question.duplicateOf}`}>
          The import found the same question text already in the bank. Edit it, move it to drafts, or make it live if both should stay.
        </AlertBanner>
      )}
      {question.reports > 0 && (
        <AlertBanner tone="danger" title={`Flagged by ${question.reports} ${question.reports === 1 ? "pupil" : "pupils"}`}>
          Check the question and answer below, fix anything wrong, then mark the flags as checked.
          <form action={closeReportsAction}>
            <input type="hidden" name="id" value={question.id} />
            <Button type="submit" variant="secondary" size="sm">Mark flags as checked</Button>
          </form>
        </AlertBanner>
      )}

      <section className={styles.preview} aria-label="How pupils see it">
        <div className={styles.row}>
          <h2 className={styles.cardTitle}>How pupils see it</h2>
          <StatusChip tone={question.status === "live" ? "success" : question.status === "in_review" ? "warning" : "neutral"}>{STATUS_LABEL[question.status]}</StatusChip>
        </div>
        {passage && <div className={styles.passage}><p className={styles.strong}>{passage.title}</p><MathText text={passage.body} /></div>}
        <p className={styles.stem}><MathText text={question.draft.stem} /></p>
        {/* eslint-disable-next-line @next/next/no-img-element -- a diagram from our own route, at most 300 KB */}
        {question.hasImage && <img src={`/practice/image/${question.id}`} alt="Diagram for this question" className={styles.diagram} />}
        {checked.ok && checked.question.options.map((o, i) => (
          <p key={i} className={styles.muted}><strong>{LETTERS[i]}.</strong> <MathText text={o} /></p>
        ))}
        {checked.ok && <p className={styles.strong}>Answer: <MathText text={answerText(checked.question)} /></p>}
        {checked.ok && checked.question.explanation && <p className={styles.muted}><MathText text={checked.question.explanation} /></p>}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Edit</h2>
        <QuestionForm
          id={question.id}
          formatId={question.formatId}
          passageId={question.passageId ?? ""}
          draft={question.draft}
          formats={formats.map((f) => ({ value: f.id, label: f.name }))}
          passages={passages.map((p) => ({ value: p.id, label: p.title }))}
        />
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Diagram</h2>
        <ActionForm action={imageAction} submitLabel="Upload picture">
          <input type="hidden" name="id" value={question.id} />
          <label className={styles.field}>
            PNG or JPEG, at most 300 KB
            <input type="file" name="image" accept="image/png,image/jpeg" />
          </label>
        </ActionForm>
        {question.hasImage && (
          <ActionForm action={imageAction} submitLabel="Remove picture" variant="secondary">
            <input type="hidden" name="id" value={question.id} />
            <input type="hidden" name="remove" value="1" />
          </ActionForm>
        )}
      </section>
    </div>
  );
}
