// "/" — the home dashboard (Figma A01 Home, S13). One page for every staff role: the tiles
// follow the person's most senior role and each section shows only with the permission it
// needs (src/features/dashboard/home.ts). Parents open on the parent portal (S11); Gate Staff
// with nothing else open on the gate scanner (Figma A01 Home / Gate).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { requireActor } from "@/features/auth/current-user";
import { getHome } from "@/features/dashboard/home";
import { homeKind } from "@/features/dashboard/rules";
import { AttentionCard, GateCard } from "@/features/dashboard/ui/HomeCards";
import { AbsenteesTable, ClaimsTable, CommentsTable, QueueTable, RevenueTable, TasksTable } from "@/features/dashboard/ui/HomeTables";
import styles from "@/features/dashboard/ui/home.module.css";
import { can } from "@/features/permissions/actor";
import { isParentOnly } from "@/features/portal/children";

export const metadata: Metadata = { title: "Home · Edupilot" };

export default async function HomePage() {
  const actor = await requireActor();
  if (isParentOnly(actor)) redirect("/parent");
  if (homeKind(actor) === "basic" && can(actor, "attendance.gate")) redirect("/gate");
  const home = await getHome(actor);
  const t = home.teaching;

  return (
    <div className={styles.page}>
      <PageHeader
        title={home.title}
        subtitle={home.subtitle}
        actions={home.primary ? <ButtonLink href={home.primary.href}>{home.primary.label}</ButtonLink> : undefined}
      />
      {home.notes.map((note) => (
        <AlertBanner key={note} tone="info" title={note} />
      ))}
      {home.tiles.length > 0 && (
        <div className={styles.tiles}>
          {home.tiles.map((tile) => (
            <StatCard key={tile.label} label={tile.label} value={tile.value} delta={tile.note} deltaTone={tile.tone ?? "success"} />
          ))}
        </div>
      )}
      {home.attention && (
        <div className={home.gate ? styles.split : undefined}>
          <AttentionCard items={home.attention} />
          {home.gate && <GateCard gate={home.gate} />}
        </div>
      )}
      {home.absentees && <AbsenteesTable title="Absentees today" rows={home.absentees} total={home.absentTotal} />}
      {home.queue && <QueueTable rows={home.queue} />}
      {home.claims && <ClaimsTable rows={home.claims.rows} canConfirm={home.claims.canConfirm} />}
      {home.revenue && <RevenueTable rows={home.revenue} termLabel={home.revenueTerm} />}
      {t && t.tasks.length + t.registers.length > 0 && <TasksTable rows={t.tasks} />}
      {t && t.registers.length > 0 && <AbsenteesTable title="Absent from my class today" rows={t.absentees} showClass={t.classArms.length > 1} />}
      {t && home.kind === "subject_teacher" && t.subjectComments.length > 0 && <CommentsTable rows={t.subjectComments} />}
      {home.tiles.length === 0 && !t && !home.attention && !home.queue && (
        <p className={styles.empty}>Your pages are in the menu.</p>
      )}
    </div>
  );
}
