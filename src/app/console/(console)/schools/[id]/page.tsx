// /console/schools/[id] — one school (phone frame P01.m2 School detail, 2071:756): status,
// counts and its Administrators, and Suspend. No desktop frame (DESIGN-GAPS).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { formatDay } from "@/lib/format";
import { getSchool } from "@/features/platform/schools";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { SCHOOL_STATUS } from "@/features/platform/ui/status";
import { StatusForm } from "@/features/platform/ui/StatusForm";

export const metadata: Metadata = { title: "School · Platform Console" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADMIN_STATUS: Record<string, string> = { active: "Signed in before", invited: "Invited", disabled: "Disabled" };

export default async function ConsoleSchoolPage({ params }: PageProps<"/console/schools/[id]">) {
  const owner = await requireOwner();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const school = await getSchool(owner, id);
  if (!school) notFound();
  const status = SCHOOL_STATUS[school.status];

  return (
    <div className={styles.page}>
      <PageHeader
        title={school.name}
        subtitle={<>Web address <span className={styles.mono}>{school.slug}</span> · added {formatDay(school.createdAt.toISOString().slice(0, 10))}</>}
        actions={<ButtonLink href="/console/schools" variant="secondary">All schools</ButtonLink>}
      />
      {school.status === "suspended" && (
        <AlertBanner tone="danger" title="This school is suspended">Nobody at the school can sign in, use a link or reset a password.</AlertBanner>
      )}
      {school.status === "onboarding" && (
        <AlertBanner title="Waiting for the Administrator">The school becomes Active when its first Administrator chooses a password.</AlertBanner>
      )}
      <div className={styles.stats}>
        <StatCard label="Status" value={status.label} deltaTone="neutral" />
        <StatCard label="Pupils" value={String(school.pupils)} delta="Active pupils" deltaTone="neutral" />
        <StatCard label="Administrators" value={String(school.admins.length)} delta={`${school.activeAdmins} signed in before`} deltaTone="neutral" />
      </div>

      <div className={`${styles.card} ${styles.tableWrap}`}>
        <table className={styles.table}>
          <caption className="visually-hidden">Administrators</caption>
          <thead>
            <tr>
              <th scope="col">Administrator</th>
              <th scope="col" className={styles.hideOnPhone}>Email</th>
              <th scope="col">Account</th>
            </tr>
          </thead>
          <tbody>
            {school.admins.map((a) => (
              <tr key={a.email}>
                <td className={styles.strong}>{a.fullName}<div className={`${styles.muted} ${styles.cards}`}>{a.email}</div></td>
                <td className={styles.hideOnPhone}>{a.email}</td>
                <td><StatusChip tone={a.status === "active" ? "success" : a.status === "invited" ? "info" : "neutral"}>{ADMIN_STATUS[a.status] ?? a.status}</StatusChip></td>
              </tr>
            ))}
            {school.admins.length === 0 && (
              <tr>
                <td colSpan={3} className={styles.empty}>No Administrator yet. Run npm run admin:create for this school.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className={`${styles.card} ${styles.cardBody}`}>
        <h2 className={styles.cardTitle}>{school.status === "suspended" ? "Lift the suspension" : "Suspend"}</h2>
        <p className={styles.itemLine}>
          {school.status === "suspended"
            ? "Everyone at the school can sign in again. Nothing was deleted while it was suspended."
            : "Nobody at the school can sign in until you lift it. People signed in now are signed out at their next page. Nothing is deleted."}
        </p>
        <StatusForm schoolId={school.id} suspended={school.status === "suspended"} />
      </div>
    </div>
  );
}
