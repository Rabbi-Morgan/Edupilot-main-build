"use client";
// Add staff / Edit staff (Figma A19.2, 2138:857). Pay is added separately, by the Accountant
// (S23 payroll). "Sign-in role" (Add staff, Administrator only) invites the person to sign in
// (S18 invitation); "Sign-in account" links the record to someone already in Users and access.
import Link from "next/link";
import { useActionState } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import styles from "@/features/pupils/ui/people.module.css";
import { saveStaffAction, type StaffFormState } from "../actions";
import { PhotoPicker } from "@/features/pupils/ui/PhotoPicker";
import { EMPLOYMENT_TYPES, STAFF_CATEGORIES, STAFF_STATUSES } from "../categories";

type Existing = {
  id: string;
  fullName: string;
  category: string;
  position: string;
  phone: string;
  email: string;
  status: string;
  userId: string | null;
  staffNumber: string;
  startDate: string | null;
  employmentType: string;
  hasPhoto: boolean;
  photoUpdatedAt: Date | null;
};

export function StaffForm({
  existing,
  users,
  roles = [],
  nextStaffNumber,
}: {
  existing?: Existing;
  nextStaffNumber?: string;
  users: { id: string; fullName: string; email: string }[];
  roles?: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState<StaffFormState, FormData>(saveStaffAction, {});
  return (
    <form action={action} className={styles.page}>
      <PageHeader
        title={existing ? `Edit ${existing.fullName}` : "Add staff"}
        subtitle="Create the staff record first. Give a sign-in only when the person needs the app."
        actions={
          <>
            <Link href="/staff" className={styles.personName} style={{ alignSelf: "center" }}>
              Cancel
            </Link>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save staff"}
            </Button>
          </>
        }
      />
      {existing && <input type="hidden" name="staffId" value={existing.id} />}
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={styles.formColumns}>
      <div className={styles.column}>
        <section className={styles.card} aria-label="Staff photo">
          <h2 className={styles.cardTitle}>Staff photo</h2>
          <PhotoPicker
            currentUrl={existing?.hasPhoto ? `/staff/${existing.id}/photo?v=${existing.photoUpdatedAt?.getTime() ?? 0}` : null}
            name={existing?.fullName ?? ""}
          />
        </section>
        <AlertBanner title="Pay is added separately">Salary and bank details are entered by the Accountant.</AlertBanner>
      </div>
      <section className={styles.card} aria-label="Staff details">
        <div className={styles.fieldGrid}>
          <Input className={styles.wide} label="Full name" name="fullName" required defaultValue={existing?.fullName} autoComplete="off" />
          <Select
            label="Category"
            name="category"
            placeholder="Select"
            required
            defaultValue={existing?.category}
            options={STAFF_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))}
          />
          <Input label="Position" name="position" placeholder="Class Teacher, Gate officer…" defaultValue={existing?.position} autoComplete="off" />
          <Input label="Phone" name="phone" type="tel" defaultValue={existing?.phone} autoComplete="off" />
          <Input label="Email" name="email" type="email" defaultValue={existing?.email} autoComplete="off" />
          <Select
            label="Status"
            name="status"
            defaultValue={existing?.status ?? "active"}
            options={STAFF_STATUSES.map((s) => ({ value: s.key, label: s.label }))}
          />
          <Input label="Start date" name="startDate" placeholder="DD/MM/YYYY" defaultValue={existing?.startDate ?? ""} autoComplete="off" />
          <Select
            label="Employment type"
            name="employmentType"
            defaultValue={existing?.employmentType ?? "full_time"}
            options={EMPLOYMENT_TYPES.map((t) => ({ value: t.key, label: t.label }))}
          />
          <Input label="Staff ID" name="staffNumberShown" disabled value={existing?.staffNumber ?? nextStaffNumber ?? ""} helper={existing ? "Printed on the staff ID card." : "Created when you save."} />
          {!existing && roles.length > 0 && (
            <Select
              label="Sign-in role"
              name="signInGroup"
              defaultValue=""
              helper="Sends an invitation to the email above. Or link an existing account below."
              options={[{ value: "", label: "No sign-in" }, ...roles.map((r) => ({ value: r.id, label: r.name }))]}
            />
          )}
          <Select
            label="Sign-in account"
            name="userId"
            defaultValue={existing?.userId ?? ""}
            helper="Optional. Invite people under Users and access first."
            options={[{ value: "", label: "No sign-in" }, ...users.map((u) => ({ value: u.id, label: `${u.fullName} (${u.email})` }))]}
          />
        </div>
      </section>
      </div>
    </form>
  );
}
