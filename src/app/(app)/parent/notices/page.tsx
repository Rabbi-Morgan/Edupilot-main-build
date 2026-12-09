// /parent/notices — important notices from the school for this parent's children (S10
// broadcasts to every parent, a child's level or a child's class). The in-app announcements
// screen (Figma A16) is later work; this is the list the A09.d1 "Notices from school" card links to.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { mayUsePortal } from "@/features/portal/children";
import { getParentNotices } from "@/features/portal/pages";
import styles from "@/features/portal/ui/portal.module.css";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Notices · Edupilot" };

export default async function ParentNoticesPage() {
  const actor = await requireActor();
  if (!mayUsePortal(actor)) redirect("/no-access");
  const { notices } = await getParentNotices(actor);
  return (
    <div className={styles.page}>
      <div>
        <h1 className={styles.greeting}>Notices</h1>
        <p className={styles.lead}>From {actor.schoolName}</p>
      </div>
      {notices.length === 0 ? (
        <p className={styles.empty}>No notices yet.</p>
      ) : (
        notices.map((n) => (
          <article key={n.id} className={styles.card}>
            <h2 className={styles.cardTitle}>{n.title}</h2>
            <p className={styles.rowMeta}>{formatDateTime(n.sentOn)}</p>
            <p className={styles.noticeBody}>{n.body}</p>
          </article>
        ))
      )}
    </div>
  );
}
