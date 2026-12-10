// /pupils/<id> — Figma A05.2 Pupil profile (desktop 2042:339, mobile 2049:1987).
// Details, guardians, siblings, subjects and the gate QR codes. The Family, Attendance,
// Results and Documents tabs belong to later sprints and are not shown yet.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Avatar } from "@/components/Avatar/Avatar";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { requirePermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { getPupilHistory } from "@/features/history/service";
import { familyQrPayload, listFamilies, qrSvg } from "@/features/pupils/families";
import { getPupil } from "@/features/pupils/pupils";
import { GuardianEditor } from "@/features/pupils/ui/GuardianEditor";
import { LastChange } from "@/features/setup/ui/LastChange";
import { PupilStatusButton } from "@/features/pupils/ui/PupilStatusButton";
import { PupilSubjects } from "@/features/pupils/ui/PupilSubjects";
import styles from "@/features/pupils/ui/people.module.css";
import { lastChangeOf } from "@/features/pupils/last-change";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Pupil · Edupilot" };

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.readField}>
      <span className={styles.readLabel}>{label}</span>
      <span className={styles.readValue}>{value || "—"}</span>
    </div>
  );
}

export default async function PupilPage({ params, searchParams }: PageProps<"/pupils/[id]">) {
  const actor = await requirePermission("pupils.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const pupil = await getPupil(actor, id);
  if (!pupil) notFound();
  const created = (await searchParams).created === "1";
  const canEdit = can(actor, "pupils.edit");
  const [family] = await listFamilies(actor, { familyIds: [pupil.familyId] });
  const [pupilQr, familyQr, change, pastTerms] = await Promise.all([
    qrSvg(pupil.admissionNumber),
    family ? qrSvg(familyQrPayload(family.qrToken)) : Promise.resolve(""),
    lastChangeOf(actor, "pupil", pupil.id),
    getPupilHistory(actor, pupil.id),
  ]);
  const photoUrl = pupil.hasPhoto ? `/pupils/${pupil.id}/photo?v=${pupil.photoUpdatedAt?.getTime() ?? 0}` : null;
  const statusChip =
    pupil.displayStatus === "withdrawn" ? (
      <StatusChip tone="neutral">Withdrawn</StatusChip>
    ) : pupil.displayStatus === "graduated" ? (
      <StatusChip tone="neutral">Graduated</StatusChip>
    ) : pupil.displayStatus === "new" ? (
      <StatusChip tone="info">New</StatusChip>
    ) : (
      <StatusChip tone="success">Active</StatusChip>
    );

  return (
    <div className={styles.page}>
      <PageHeader
        title={pupil.name}
        subtitle={`${pupil.className ?? "No class"} · ${pupil.admissionNumber}`}
        actions={
          canEdit && (
            <>
              {pupil.status !== "graduated" && <PupilStatusButton pupilId={pupil.id} name={pupil.name} withdrawn={pupil.status === "withdrawn"} />}
              <ButtonLink href={`/pupils/${pupil.id}/edit`}>Edit details</ButtonLink>
            </>
          )
        }
      />
      {created && (
        <AlertBanner tone="success" title={`${pupil.name} added`}>
          School ID {pupil.admissionNumber}. The gate QR codes are below.
        </AlertBanner>
      )}

      <div className={styles.twoColumns}>
        <div className={styles.column}>
          <section className={styles.card} aria-label="Details">
            <div className={styles.profileHead}>
              <Avatar name={pupil.name} size={72} photoUrl={photoUrl} />
              <div className={styles.stack} style={{ gap: 8 }}>
                <p className={styles.cardTitle}>{pupil.name}</p>
                <div className={styles.chips}>
                  {statusChip}
                  {pupil.className && <StatusChip tone="brand">{pupil.className}</StatusChip>}
                </div>
              </div>
            </div>
            <div className={styles.fieldGrid}>
              <Field label="Date of birth" value={formatDay(pupil.dateOfBirth)} />
              <Field label="Gender" value={pupil.gender === "female" ? "Female" : "Male"} />
              <Field label="Admission number" value={pupil.admissionNumber} />
              <Field label="Date admitted" value={formatDay(pupil.admissionDate)} />
              <div className={styles.wide}>
                <Field label="Home address" value={pupil.homeAddress} />
              </div>
            </div>
          </section>

          <section className={styles.card} aria-labelledby="subjects-title">
            <div>
              <h2 id="subjects-title" className={styles.cardTitle}>
                Subjects
              </h2>
              <p className={styles.muted}>Every subject of the level is ticked at first. Untick electives the pupil does not take.</p>
            </div>
            <PupilSubjects pupilId={pupil.id} subjects={pupil.subjects} canEdit={canEdit} />
          </section>

          {/* S17: results imported from the school's old spreadsheets (read only). No Figma frame:
              DESIGN-GAPS. Shown only when there are some. */}
          {pastTerms.length > 0 && (
            <section className={styles.card} aria-labelledby="past-title">
              <div>
                <h2 id="past-title" className={styles.cardTitle}>
                  Past results
                </h2>
                <p className={styles.muted}>Imported from earlier sessions. Read only.</p>
              </div>
              {pastTerms.map((t) => (
                <details key={`${t.sessionName}-${t.term}`}>
                  <summary>
                    {t.sessionName} · Term {t.term} · {t.className}
                    {t.average !== null && ` · average ${t.average.toFixed(1)}%`}
                  </summary>
                  <ul className={styles.muted}>
                    {t.rows.map((r) => (
                      <li key={r.subject}>
                        {r.subject}: {[r.score !== null ? `${r.score}` : "", r.grade, r.comment].filter(Boolean).join(" · ")}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </section>
          )}
        </div>

        <div className={styles.column}>
          <section className={styles.card} aria-labelledby="guardians-title">
            <div>
              <h2 id="guardians-title" className={styles.cardTitle}>
                Guardians
              </h2>
              <p className={styles.muted}>Linked to this pupil. They see this child in the parent portal.</p>
            </div>
            <GuardianEditor familyId={pupil.familyId} guardians={pupil.guardians} canEdit={canEdit} />
          </section>

          <section className={styles.card} aria-labelledby="siblings-title">
            <h2 id="siblings-title" className={styles.cardTitle}>
              Siblings in school
            </h2>
            {pupil.siblings.length === 0 && <p className={styles.cardText}>None.</p>}
            {pupil.siblings.map((s) => (
              <Link key={s.id} href={`/pupils/${s.id}`} className={styles.person}>
                <Avatar name={s.name} size={36} />
                <span>
                  <span className={styles.personName}>{s.name}</span>
                  <br />
                  <span className={styles.personMeta}>{s.className ?? "No class"}</span>
                </span>
              </Link>
            ))}
          </section>

          <section className={styles.card} aria-labelledby="qr-title">
            <h2 id="qr-title" className={styles.cardTitle}>
              Gate QR codes
            </h2>
            <div className={styles.listItem} style={{ alignItems: "center" }}>
              <div>
                <p className={styles.personName}>Pupil</p>
                <p className={styles.personMeta}>{pupil.admissionNumber}</p>
              </div>
              <div className={styles.qr} style={{ width: 88, height: 88 }} dangerouslySetInnerHTML={{ __html: pupilQr }} />
            </div>
            {family && (
              <div className={styles.listItem} style={{ alignItems: "center" }}>
                <div>
                  <p className={styles.personName}>{family.name}</p>
                  <p className={styles.personMeta}>
                    One card for {family.children.length} child{family.children.length === 1 ? "" : "ren"} ·{" "}
                    <Link href={`/pupils/families?q=${encodeURIComponent(family.name)}`}>Families and QR</Link>
                  </p>
                </div>
                <div className={styles.qr} style={{ width: 88, height: 88 }} dangerouslySetInnerHTML={{ __html: familyQr }} />
              </div>
            )}
          </section>
        </div>
      </div>
      <LastChange change={change} />
    </div>
  );
}
