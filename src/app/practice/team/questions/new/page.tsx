// /practice/team/questions/new — Figma Q07 "New question". New questions start In review.
import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { listFormats, listPassages } from "@/features/practice/catalogue";
import { requireEditor } from "@/features/practice/session";
import { QuestionForm } from "@/features/practice/ui/QuestionForm";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "New question · Edupilot Practice" };

export default async function NewQuestionPage() {
  const user = await requireEditor();
  const [formats, passages] = await Promise.all([listFormats(), listPassages(user)]);
  return (
    <div className={styles.page}>
      <PageHeader title="New question" subtitle="It starts In review. Make it live from its page once checked." />
      <section className={styles.card}>
        <QuestionForm
          id={null}
          formatId=""
          passageId=""
          draft={{ subject: "", topic: "", level: "", type: "", stem: "", options: [], answer: "", explanation: "" }}
          formats={formats.map((f) => ({ value: f.id, label: f.name }))}
          passages={passages.map((p) => ({ value: p.id, label: p.title }))}
        />
      </section>
    </div>
  );
}
