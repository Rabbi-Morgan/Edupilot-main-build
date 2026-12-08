"use client";
// Add pupil (Figma A05.4, 2136:476) and Edit pupil (A05.5, 2136:721), one form for both.
// Adding also takes the primary guardian; a guardian phone that is already on file puts
// the child into that family (siblings share one family QR). Editing guardians happens on
// the pupil's page. Transport route waits for S12 (docs/DESIGN-GAPS.md).
import Link from "next/link";
import { useActionState, useState } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { createPupilAction, updatePupilAction, type PupilFormState } from "../actions";
import styles from "./people.module.css";
import { PhotoPicker } from "./PhotoPicker";

type Existing = {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  classArmId: string | null;
  admissionDate: string;
  homeAddress: string;
  admissionNumber: string;
  photoUrl: string | null;
};

export function PupilForm({
  arms,
  existing,
  nextSchoolId,
}: {
  arms: { id: string; label: string }[];
  existing?: Existing;
  nextSchoolId?: string;
}) {
  const [state, action, pending] = useActionState<PupilFormState, FormData>(
    existing ? updatePupilAction : createPupilAction,
    {},
  );
  const [name, setName] = useState(existing ? `${existing.firstName} ${existing.lastName}` : "");

  return (
    <form action={action} className={styles.page}>
      <PageHeader
        title={existing ? `Edit ${existing.firstName} ${existing.lastName}` : "Add pupil"}
        subtitle={existing ? `${existing.admissionNumber}` : "The school ID and gate QR code are created when you save."}
        actions={
          <>
            <Link href={existing ? `/pupils/${existing.id}` : "/pupils"} className={styles.personName} style={{ alignSelf: "center" }}>
              Cancel
            </Link>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : existing ? "Save changes" : "Save pupil"}
            </Button>
          </>
        }
      />
      {existing && <input type="hidden" name="pupilId" value={existing.id} />}
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}

      <div className={styles.formColumns}>
        <div className={styles.column}>
          <section className={styles.card} aria-labelledby="photo-title">
            <h2 id="photo-title" className={styles.cardTitle}>
              Pupil photo
            </h2>
            <PhotoPicker currentUrl={existing?.photoUrl ?? null} name={name} />
          </section>
          {!existing && (
            <AlertBanner title="Family QR card">
              A guardian phone number already on file puts this child in that family, so siblings share one QR card.
            </AlertBanner>
          )}
        </div>

        <section className={styles.card} aria-labelledby="details-title">
          <h2 id="details-title" className={styles.cardTitle}>
            Pupil details
          </h2>
          <div className={styles.fieldGrid}>
            <Input
              label="First name"
              name="firstName"
              required
              helper="Required"
              defaultValue={existing?.firstName}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
            <Input label="Last name" name="lastName" required helper="Required" defaultValue={existing?.lastName} autoComplete="off" />
            <Input label="Date of birth" name="dateOfBirth" type="date" required defaultValue={existing?.dateOfBirth} />
            <Select
              label="Gender"
              name="gender"
              placeholder="Select"
              required
              defaultValue={existing?.gender}
              options={[
                { value: "female", label: "Female" },
                { value: "male", label: "Male" },
              ]}
            />
            <Select
              label="Class"
              name="classArmId"
              placeholder={arms.length ? "Select a class" : "Add classes in School setup first"}
              required
              defaultValue={existing?.classArmId ?? undefined}
              options={arms.map((a) => ({ value: a.id, label: a.label }))}
            />
            <Input
              label="Admission date"
              name="admissionDate"
              type="date"
              defaultValue={existing?.admissionDate}
              helper={existing ? undefined : "Leave empty for today."}
            />
            <Input className={styles.wide} label="Home address" name="homeAddress" defaultValue={existing?.homeAddress} />
            {!existing && (
              <>
                <Input label="Guardian name" name="guardianName" required helper="Primary contact" autoComplete="off" />
                <Input label="Guardian phone" name="guardianPhone" type="tel" required helper="Used for notices" autoComplete="off" />
                <Input label="Relationship" name="guardianRelationship" placeholder="Mother, Father, Aunt…" autoComplete="off" />
                <Input label="Guardian email" name="guardianEmail" type="email" autoComplete="off" />
                <Input
                  className={styles.wide}
                  label="School ID"
                  name="schoolIdPreview"
                  value={nextSchoolId ?? ""}
                  readOnly
                  disabled
                  helper="Created when you save. It is also the pupil's gate QR code."
                />
              </>
            )}
          </div>
        </section>
      </div>
    </form>
  );
}
