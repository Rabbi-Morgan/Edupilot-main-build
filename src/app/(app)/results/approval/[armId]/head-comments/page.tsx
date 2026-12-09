// /results/approval/[armId]/head-comments — the Head of School comment on each pupil (Figma
// A07.21). "Approve results" holders and "Edit any score or comment" only (checked on the server).
// Signatures are not built yet (BACKLOG).
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requireAnyPermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { getComments } from "@/features/results/comments";
import { CommentsForm } from "@/features/results/ui/CommentsForm";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Head of School comment · Edupilot" };

export default async function HeadCommentsPage({ params, searchParams }: PageProps<"/results/approval/[armId]/head-comments">) {
  const actor = await requireAnyPermission("results.approve", "results.edit_any");
  const { armId } = await params;
  const query = await searchParams;
  let data;
  try {
    data = await getComments(actor, armId, "headComment");
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Head of School comment" />
        <section className={styles.card}>
          <p className={styles.cardText}>{error.message}</p>
        </section>
      </div>
    );
  }
  return (
    <div className={styles.page}>
      <PageHeader title="Head of School comment" subtitle={`${data.arm.label} · ${data.rows.length} pupils · ${data.term.label}`}>
        <Link href={`/results/approval/${armId}`}>← {data.arm.label} approval</Link>
      </PageHeader>
      {query.saved && <AlertBanner tone="success" title="Comments saved" />}
      <AlertBanner title="One comment for each pupil">The comment prints on every report card, early years and scored.</AlertBanner>
      <CommentsForm armId={armId} field="headComment" rows={data.rows} editable={data.editable} />
    </div>
  );
}
