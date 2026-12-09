// /results/class-comment?arm= — the class teacher's comment on each pupil (Figma A07.11,
// without the comment bank: BACKLOG). Class teacher of the arm only, checked on the server.
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requireAnyPermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { getComments } from "@/features/results/comments";
import { CommentsForm } from "@/features/results/ui/CommentsForm";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Class comment · Edupilot" };

export default async function ClassCommentPage({ searchParams }: PageProps<"/results/class-comment">) {
  const actor = await requireAnyPermission("scores.enter", "results.edit_any", "results.approve");
  const params = await searchParams;
  let data;
  try {
    data = await getComments(actor, String(params.arm ?? ""), "classTeacherComment");
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Class comment" />
        <section className={styles.card}>
          <p className={styles.cardText}>{error.message}</p>
        </section>
      </div>
    );
  }
  return (
    <div className={styles.page}>
      <PageHeader title="Class comment" subtitle={`${data.arm.label} · ${data.term.label} · Class teacher only`}>
        <Link href="/results">← Score entry</Link>
      </PageHeader>
      {params.saved && <AlertBanner tone="success" title="Comments saved" />}
      {data.approval && !data.editable && (
        <AlertBanner title="These results are approved">To change a comment, ask an approver to reopen the class.</AlertBanner>
      )}
      <CommentsForm armId={data.arm.id} field="classTeacherComment" rows={data.rows} editable={data.editable} />
    </div>
  );
}
