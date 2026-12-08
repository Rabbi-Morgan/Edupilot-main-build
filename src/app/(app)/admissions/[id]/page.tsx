// /admissions/[id] — Figma A11.d2 Application detail (desktop 2055:209, mobile 2055:493).
// Applicant and family, the stage (status, test date and result), interview notes, and the
// decision buttons. The Documents card waits for later (owner's choice, docs/BACKLOG.md).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { getApplication } from "@/features/admissions/applications";
import { dayAndTime, shortDay, toDateTimeInput } from "@/features/admissions/format";
import { statusLabel, statusTone } from "@/features/admissions/statuses";
import { ApplicationActions } from "@/features/admissions/ui/ApplicationActions";
import { AssessmentForm } from "@/features/admissions/ui/AssessmentForm";
import { requirePermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { lastChangeOf } from "@/features/pupils/last-change";
import styles from "@/features/pupils/ui/people.module.css";
import { LastChange } from "@/features/setup/ui/LastChange";
import { formatDay } from "@/lib/format";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Application · Edupilot" };

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className={styles.readField}>
      <span className={styles.readLabel}>{label}</span>
      <span className={styles.readValue}>{value || "—"}</span>
    </div>
  );
}

export default async function ApplicationPage({ params, searchParams }: PageProps<"/admissions/[id]">) {
  const actor = await requirePermission("admissions.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [app, change] = await Promise.all([getApplication(actor, id), lastChangeOf(actor, "application", id)]);
  if (!app) notFound();
  const created = (await searchParams).created === "1";
  const manage = can(actor, "admissions.manage");
  const name = `${app.firstName} ${app.lastName}`;
  const open = app.status === "received" || app.status === "test_scheduled";

  return (
    <div className={styles.page}>
      <PageHeader
        title={name}
        subtitle={`Applying for ${app.className} · Application ${app.reference}`}
        actions={
          manage && (
            <>
              {open && (
                <ButtonLink href={`/admissions/${app.id}/edit`} variant="secondary">
                  Edit details
                </ButtonLink>
              )}
              <ApplicationActions
                id={app.id}
                name={name}
                status={app.status}
                testAt={toDateTimeInput(app.testAt)}
                startDate={app.startDate ?? ""}
                armChoices={app.armChoices}
                existingPupil={app.existingPupil?.admissionNumber ?? null}
                joinsFamily={app.joinsFamily}
              />
            </>
          )
        }
      />

      {created && (
        <AlertBanner tone="success" title={`Application ${app.reference} saved`}>
          Schedule a test, or admit straight away.
        </AlertBanner>
      )}
      {app.pupil && (
        <AlertBanner tone="success" title={`Admitted as ${app.pupil.admissionNumber}`}>
          <Link href={`/pupils/${app.pupil.id}`}>Open the pupil record</Link>
        </AlertBanner>
      )}
      {app.existingPupil && (
        <AlertBanner tone="warning" title="This child may already be a pupil">
          {name} with the same date of birth is {app.existingPupil.admissionNumber}.{" "}
          <Link href={`/pupils/${app.existingPupil.id}`}>Check the record</Link>
        </AlertBanner>
      )}

      <div className={styles.twoColumns}>
        <div className={styles.column}>
          <section className={styles.card} aria-labelledby="family-title">
            <h2 id="family-title" className={styles.cardTitle}>
              Applicant and family
            </h2>
            <div className={styles.fieldGrid}>
              <Field label="Full name" value={name} />
              <Field label="Date of birth" value={formatDay(app.dateOfBirth)} />
              <Field label="Gender" value={app.gender === "female" ? "Female" : "Male"} />
              <Field label="Applying for" value={app.className} />
              <Field label="Previous school" value={app.previousSchool} />
              <Field label="Wanted start date" value={app.startDate ? formatDay(app.startDate) : ""} />
              <div className={styles.wide}>
                <Field label="Home address" value={app.homeAddress} />
              </div>
              <Field label="Guardian" value={`${app.guardianName}${app.guardianRelationship ? ` · ${app.guardianRelationship}` : ""}`} />
              <Field label="Phone" value={formatPhone(app.guardianPhone)} />
              <Field label="Email" value={app.guardianEmail} />
              <Field label="Received" value={`${shortDay(app.createdAt)} · ${app.source === "online" ? "online form" : "at the office"}`} />
            </div>
            {app.joinsFamily && app.status !== "admitted" && (
              <p className={styles.muted}>This phone number is already on file: on Admit, the child joins that family and its QR card.</p>
            )}
          </section>
        </div>

        <div className={styles.column}>
          <section className={styles.card} aria-labelledby="stage-title">
            <h2 id="stage-title" className={styles.cardTitle}>
              Stage
            </h2>
            <span>
              <StatusChip tone={statusTone(app.status)}>
                {app.status === "test_scheduled" && app.testAt ? `Test scheduled · ${dayAndTime(app.testAt)}` : statusLabel(app.status)}
              </StatusChip>
            </span>
            {app.status === "declined" && app.declineReason && <p className={styles.cardText}>Reason: {app.declineReason}</p>}
            {app.decidedAt && <p className={styles.muted}>Decided {shortDay(app.decidedAt)}</p>}
          </section>

          <section className={styles.card} aria-labelledby="notes-title">
            <h2 id="notes-title" className={styles.cardTitle}>
              Entrance assessment and notes
            </h2>
            <AssessmentForm id={app.id} testResult={app.testResult} notes={app.notes} readOnly={!manage} />
          </section>
        </div>
      </div>

      <LastChange change={change} />
    </div>
  );
}
