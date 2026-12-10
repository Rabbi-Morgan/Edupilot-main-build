// /practice/team/formats — exam formats and their categories (Figma Q08 2082:654, phone
// Q08.m 2082:829): Nigerian national, international and school-level. Figma's per-format
// paper layout (sections, timing) belongs to the S16 mock builder.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { Table } from "@/components/Table/Table";
import { saveFormatAction } from "@/features/practice/actions";
import { listFormats } from "@/features/practice/catalogue";
import { CATEGORIES } from "@/features/practice/rules";
import { requireEditor } from "@/features/practice/session";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Exam formats · Edupilot Practice" };

export default async function FormatsPage() {
  await requireEditor();
  const formats = await listFormats();
  return (
    <div className={styles.page}>
      <PageHeader title="Exam formats" subtitle="The exams questions are written for. Learners pick one on their home page." />
      <Table
        caption="Exam formats"
        columns={[
          { key: "name", header: "Exam" },
          { key: "category", header: "Category", width: 180 },
          { key: "forClass", header: "Class", width: 120 },
          { key: "questions", header: "Questions", width: 110, align: "right" },
          { key: "live", header: "Live", width: 90, align: "right" },
        ]}
        rows={formats}
        rowKey={(f) => f.id}
        render={{ category: (f) => CATEGORIES.find((c) => c.value === f.category)?.label ?? f.category }}
      />
      {formats.map((f) => (
        <details key={f.id} className={styles.card}>
          <summary className={styles.strong}>Rename {f.name}</summary>
          <ActionForm action={saveFormatAction} submitLabel="Save" className={styles.form}>
            <input type="hidden" name="id" value={f.id} />
            <Input label="Exam name" name="name" defaultValue={f.name} required />
            <Select label="Category" name="category" options={CATEGORIES} defaultValue={f.category} />
            <Input label="Class (shown to learners)" name="forClass" defaultValue={f.forClass} />
          </ActionForm>
        </details>
      ))}
      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Add an exam</h2>
        <ActionForm action={saveFormatAction} submitLabel="Add exam" className={styles.form}>
          <Input label="Exam name" name="name" placeholder="e.g. JAMB UTME" required />
          <Select label="Category" name="category" options={CATEGORIES} defaultValue="national" />
          <Input label="Class (shown to learners)" name="forClass" placeholder="e.g. SS 3" />
        </ActionForm>
      </section>
    </div>
  );
}
