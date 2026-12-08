"use client";
// Add staff / Edit staff. Figma A19.2 (2138:857) belongs to Staff and Payroll; S3 builds
// only its non-pay fields (owner's choice). "Sign-in account" links the record to a person
// in Users and access, so the S7 score screens know which teacher is signed in.
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import styles from "@/features/pupils/ui/people.module.css";
import { saveStaffAction, type StaffFormState } from "../actions";
import { STAFF_CATEGORIES, STAFF_STATUSES } from "../categories";

type Existing = {
  id: string;
  fullName: string;
  category: string;
  position: string;
  phone: string;
  email: string;
  status: string;
  userId: string | null;
};

export function StaffForm({ existing, users }: { existing?: Existing; users: { id: string; fullName: string; email: string }[] }) {
  const [state, action, pending] = useActionState<StaffFormState, FormData>(saveStaffAction, {});
  return (
    <form action={action} className={styles.page}>
      <PageHeader
        title={existing ? `Edit ${existing.fullName}` : "Add staff"}
        subtitle="Everyone who works at the school, with or without a sign-in. Pay details come later, with payroll."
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
          <Select
            label="Sign-in account"
            name="userId"
            defaultValue={existing?.userId ?? ""}
            helper="Optional. Invite people under Users and access first."
            options={[{ value: "", label: "No sign-in" }, ...users.map((u) => ({ value: u.id, label: `${u.fullName} (${u.email})` }))]}
          />
        </div>
      </section>
    </form>
  );
}
