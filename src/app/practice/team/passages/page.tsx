// /practice/team/passages — reading passages several questions share. No Figma frame:
// logged in docs/DESIGN-GAPS.md. Passages also arrive through the import.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { savePassageAction } from "@/features/practice/actions";
import { listPassages } from "@/features/practice/catalogue";
import { requireEditor } from "@/features/practice/session";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Passages · Edupilot Practice" };

export default async function PassagesPage() {
  const user = await requireEditor();
  const passages = await listPassages(user);
  const form = (p?: { id: string; title: string; body: string }) => (
    <ActionForm action={savePassageAction} submitLabel={p ? "Save" : "Add passage"} className={styles.form}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <Input label="Title" name="title" defaultValue={p?.title} required className={styles.full} />
      <label className={`${styles.field} ${styles.full}`}>
        Passage text
        <textarea name="body" className={styles.textarea} defaultValue={p?.body} rows={8} required />
      </label>
    </ActionForm>
  );
  return (
    <div className={styles.page}>
      <PageHeader title="Passages" subtitle="Reading passages for comprehension. Pick one on a question to show it above the question." />
      {passages.length === 0 && <p className={styles.muted}>No passages yet.</p>}
      {passages.map((p) => (
        <details key={p.id} className={styles.card}>
          <summary className={styles.strong}>{p.title}</summary>
          {form(p)}
        </details>
      ))}
      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Add a passage</h2>
        {form()}
      </section>
    </div>
  );
}
