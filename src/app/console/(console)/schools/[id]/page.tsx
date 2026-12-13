// /console/schools/[id] — Figma P01.6 School detail (2175:1810), phone P01.m2. Counts only, never
// school records. Tabs (?tab=): Overview, Licence, Usage, Administrator, Activity.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Input } from "@/components/Input/Input";
import { changeAddressAction } from "@/features/platform/actions";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { LICENCE_KINDS, getSchool, type SchoolDetail } from "@/features/platform/schools";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { ResendButton } from "@/features/platform/ui/ResendForm";
import { SCHOOL_STATUS } from "@/features/platform/ui/status";
import { FEATURES } from "@/features/school-features/rules";
import { schoolAddressLabel, schoolOrigin } from "@/features/school-address/server";
import { formatDay, formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "School · Platform Console" };
export const dynamic = "force-dynamic";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "licence", label: "Licence" },
  { key: "usage", label: "Usage" },
  { key: "administrator", label: "Administrator" },
  { key: "activity", label: "Activity" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const ADMIN_STATUS: Record<string, string> = { active: "Active", invited: "Invited", disabled: "Disabled" };

const STATUS_TEXT: Record<SchoolDetail["status"], (s: SchoolDetail) => string> = {
  onboarding: () => "Waiting for the first Administrator to set a password. The school becomes Active then.",
  active: () => "The school can sign in.",
  grace: (s) => `The school can sign in until ${formatDay(s.graceEndsOn)}. The Administrator sees a banner that the licence has lapsed.`,
  suspended: () => "Staff and parents cannot sign in. Data is kept. The gate keeps recording scans.",
};

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

function LicenceCard({ school }: { school: SchoolDetail }) {
  const l = school.licence;
  return (
    <div className={`${styles.card} ${styles.cardBody}`}>
      <h2 className={styles.cardTitle}>Licence</h2>
      {l ? (
        <dl className={styles.review}>
          <dt>Licence</dt>
          <dd>{LICENCE_KINDS.find((k) => k.key === l.kind)?.label}</dd>
          <dt>Started</dt>
          <dd>{formatDay(l.startsOn)}</dd>
          <dt>Year one ends</dt>
          <dd>{formatDay(l.yearOneEndsOn)}</dd>
          <dt>Fee</dt>
          <dd>
            {naira(l.licenceFee)}, then {naira(l.maintenanceFee)} a year
          </dd>
          <dt>Paid on</dt>
          <dd>{l.paidOn ? formatDay(l.paidOn) : "Not recorded yet"}</dd>
          <dt>Pupils expected</dt>
          <dd>{l.pupilsExpected}</dd>
        </dl>
      ) : (
        <p className={styles.itemLine}>No licence recorded for this school yet. Licences and renewals come with P02.</p>
      )}
    </div>
  );
}

export default async function ConsoleSchoolPage({ params, searchParams }: PageProps<"/console/schools/[id]">) {
  const owner = await requireOwner();
  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const school = await getSchool(owner, id);
  if (!school) notFound();
  const tab: TabKey = TABS.some((t) => t.key === rawTab) ? (rawTab as TabKey) : "overview";
  const status = SCHOOL_STATUS[school.status];
  const firstAdmin = school.admins[0];
  const waitingAdmin = school.admins.some((a) => a.status === "invited");

  return (
    <div className={styles.page}>
      <PageHeader
        title={school.name}
        subtitle={
          <>
            <span className={styles.mono}>{schoolAddressLabel(school.slug)}</span>
            {school.idPrefix && ` · ID prefix ${school.idPrefix}`}
          </>
        }
        actions={
          owner.role === "owner" ? (
            <div className={`${styles.row} ${styles.headerActions}`}>
              <ButtonLink href={`/console/schools/${school.id}/features`} variant="secondary">
                Feature switches
              </ButtonLink>
              <ButtonLink href={`/console/schools/${school.id}/status`} variant="secondary">
                Change status
              </ButtonLink>
              <ResendButton schoolId={school.id} disabled={!waitingAdmin || school.status === "suspended"} />
            </div>
          ) : (
            <ButtonLink href={`/console/schools/${school.id}/features`} variant="secondary">
              Feature switches
            </ButtonLink>
          )
        }
      >
        <nav className={styles.steps} aria-label="School sections">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={t.key === "overview" ? `/console/schools/${school.id}` : `/console/schools/${school.id}?tab=${t.key}`}
              className={`${styles.step} ${tab === t.key ? styles.stepOn : ""}`}
              aria-current={tab === t.key ? "page" : undefined}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </PageHeader>

      {(tab === "overview" || tab === "usage") && (
        <div className={styles.stats}>
          <StatCard label="Pupils" value={String(school.counts.pupils)} delta={school.level || "Active pupils"} deltaTone="neutral" />
          <StatCard label="Staff accounts" value={String(school.counts.staff)} delta={invitationsOpen(school.counts.staffInvited)} deltaTone="neutral" />
          <StatCard label="Parent accounts" value={String(school.counts.parents)} delta={invitationsOpen(school.counts.parentsInvited)} deltaTone="neutral" />
          <StatCard
            label="Last activity"
            value={school.lastActivity ? formatWhen(school.lastActivity.at) : "None yet"}
            delta={school.lastActivity?.what}
            deltaTone="neutral"
          />
        </div>
      )}

      {tab === "overview" && (
        <div className={styles.detail}>
          <div className={styles.side}>
            <div className={`${styles.card} ${styles.cardBody}`}>
              <h2 className={styles.cardTitle}>School</h2>
              <dl className={styles.review}>
                <dt>Name</dt>
                <dd>{school.name}</dd>
                <dt>Web address</dt>
                <dd>
                  <a href={schoolOrigin(school.slug)} className={styles.mono} target="_blank" rel="noreferrer">
                    {schoolAddressLabel(school.slug)}
                  </a>
                </dd>
                <dt>Level</dt>
                <dd>{school.level || "Not set"}</dd>
                <dt>Created</dt>
                <dd>{formatDay(school.createdAt.toISOString().slice(0, 10))}</dd>
                <dt>Administrator</dt>
                <dd>
                  {firstAdmin
                    ? `${firstAdmin.fullName}, ${firstAdmin.status === "active" ? `active${firstAdmin.lastSignInAt ? ` since ${formatDay(firstAdmin.lastSignInAt.toISOString().slice(0, 10))}` : ""}` : "invited"}`
                    : "None yet"}
                </dd>
              </dl>
            </div>
            <LicenceCard school={school} />
            {owner.role === "owner" && (
              <div className={`${styles.card} ${styles.cardBody}`}>
                <h2 className={styles.cardTitle}>Change web address</h2>
                <p className={styles.itemLine}>The old address keeps forwarding for 90 days, and no other school can take it meanwhile. The Administrators are emailed.</p>
                <ActionForm action={changeAddressAction} submitLabel="Change address" pendingLabel="Changing…" variant="secondary">
                  <input type="hidden" name="schoolId" value={school.id} />
                  <Input label="New web address" name="slug" defaultValue={school.slug} required autoCapitalize="none" spellCheck={false} />
                </ActionForm>
              </div>
            )}
          </div>
          <div className={styles.side}>
            <div className={`${styles.card} ${styles.cardBody}`}>
              <h2 className={styles.cardTitle}>Status</h2>
              <div>
                <StatusChip tone={status.tone}>{status.label}</StatusChip>
              </div>
              <p className={styles.itemLine}>{STATUS_TEXT[school.status](school)}</p>
              {school.statusReason && <p className={styles.muted}>Reason: {school.statusReason}</p>}
            </div>
            <div className={`${styles.card} ${styles.cardBody}`}>
              <h2 className={styles.cardTitle}>Privacy</h2>
              <p className={styles.itemLine}>School records are hidden here. Only counts are shown. Time-limited support access comes with P03.</p>
            </div>
          </div>
        </div>
      )}

      {tab === "licence" && <LicenceCard school={school} />}

      {tab === "usage" && (
        <div className={`${styles.card} ${styles.cardBody}`}>
          <h2 className={styles.cardTitle}>Modules switched on</h2>
          <dl className={styles.review}>
            {FEATURES.map((f) => [
              <dt key={`${f.key}-t`}>{f.label}</dt>,
              <dd key={`${f.key}-d`}>{school.features[f.key] ? "On" : "Off"}</dd>,
            ])}
          </dl>
        </div>
      )}

      {tab === "administrator" && (
        <div className={`${styles.card} ${styles.tableWrap}`}>
          <table className={styles.table}>
            <caption className="visually-hidden">Administrators</caption>
            <thead>
              <tr>
                <th scope="col">Administrator</th>
                <th scope="col" className={styles.hideOnPhone}>
                  Email
                </th>
                <th scope="col">Account</th>
              </tr>
            </thead>
            <tbody>
              {school.admins.map((a) => (
                <tr key={a.id}>
                  <td className={styles.strong}>
                    {a.fullName}
                    <div className={`${styles.muted} ${styles.cards}`}>{a.email}</div>
                  </td>
                  <td className={styles.hideOnPhone}>{a.email}</td>
                  <td>
                    <StatusChip tone={a.status === "active" ? "success" : a.status === "invited" ? "info" : "neutral"}>{ADMIN_STATUS[a.status] ?? a.status}</StatusChip>
                  </td>
                </tr>
              ))}
              {school.admins.length === 0 && (
                <tr>
                  <td colSpan={3} className={styles.empty}>
                    No Administrator yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "activity" && (
        <div className={`${styles.card} ${styles.tableWrap}`}>
          <table className={styles.table}>
            <caption className="visually-hidden">Console actions for this school</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Who</th>
                <th scope="col">What</th>
              </tr>
            </thead>
            <tbody>
              {school.activity.map((a) => (
                <tr key={a.id}>
                  <td className={styles.muted}>{formatWhen(a.createdAt)}</td>
                  <td>{a.ownerName}</td>
                  <td>{a.summary}</td>
                </tr>
              ))}
              {school.activity.length === 0 && (
                <tr>
                  <td colSpan={3} className={styles.empty}>
                    No console actions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function invitationsOpen(count: number): string {
  return count === 1 ? "1 invitation open" : `${count} invitations open`;
}
