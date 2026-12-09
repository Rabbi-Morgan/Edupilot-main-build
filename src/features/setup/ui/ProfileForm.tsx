"use client";
// School profile form. Figma A03.1 (desktop 2039:74, mobile 2049:712).
// "Discard" puts the fields back as they were saved; "Save changes" sends them all.
// The bank account card has no Figma frame (docs/DESIGN-GAPS.md); it reuses the card and
// Text Field styles. The logo saves on its own as soon as a file is chosen (LogoUpload).
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { saveProfileAction, type SetupFormState } from "../actions";
import type { Profile } from "../profile";
import { THEMES } from "../themes";
import { LogoUpload } from "./LogoUpload";
import { SetupHeader } from "./SetupHeader";
import styles from "./setup.module.css";
import { useDoneToast } from "./useDoneToast";

export function ProfileForm({ profile, logoUrl }: { profile: Profile; logoUrl: string | null }) {
  const [state, action, pending] = useActionState<SetupFormState, FormData>(saveProfileAction, {});
  useDoneToast(state, "School profile saved");

  return (
    <form action={action} className={styles.page}>
      <SetupHeader
        current="profile"
        action={
          <div className={styles.formActions}>
            <Button type="reset" variant="secondary">
              Discard
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        }
      />

      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}

      <div className={styles.twoColumns}>
        <div className={styles.column}>
          <section className={styles.card} aria-labelledby="identity-title">
            <h2 id="identity-title" className={styles.cardTitle}>
              School identity
            </h2>
            <div className={styles.fieldGrid}>
              <Input className={styles.wide} label="School name" name="name" defaultValue={profile.name} required />
              <Input label="Short name" name="shortName" defaultValue={profile.shortName} />
              <Input label="Motto" name="motto" defaultValue={profile.motto} />
              <Input
                label="Head of School name"
                name="headName"
                defaultValue={profile.headName}
                helper="Printed under the Head of School signature on report cards."
              />
              <Input
                className={styles.wide}
                label="School type"
                name="schoolType"
                defaultValue={profile.schoolType}
                placeholder="e.g. Nursery, Primary and Secondary"
              />
              <Input className={styles.wide} label="Address" name="address" defaultValue={profile.address} />
              <Input label="Phone" name="phone" type="tel" defaultValue={profile.phone} />
              <Input
                label="Email"
                name="email"
                type="email"
                defaultValue={profile.email}
                helper="Used as reply-to for notices."
              />
              <Input className={styles.wide} label="Website" name="website" defaultValue={profile.website} />
            </div>
          </section>

          <section className={styles.card} aria-labelledby="bank-title">
            <div>
              <h2 id="bank-title" className={styles.cardTitle}>
                Bank account
              </h2>
              <p className={styles.cardText}>Shown to parents on invoices and the payments page.</p>
            </div>
            <div className={styles.fieldGrid}>
              <Input label="Bank name" name="bankName" defaultValue={profile.bankName} />
              <Input label="Account name" name="bankAccountName" defaultValue={profile.bankAccountName} />
              <Input
                label="Account number"
                name="bankAccountNumber"
                inputMode="numeric"
                defaultValue={profile.bankAccountNumber}
              />
            </div>
          </section>
        </div>

        <div className={`${styles.column} ${styles.logoFirst}`}>
          <section className={styles.card} aria-labelledby="branding-title">
            <h2 id="branding-title" className={styles.cardTitle}>
              Logo and branding
            </h2>
            <LogoUpload logoUrl={logoUrl} />
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>Colour theme</legend>
              <div className={styles.themes}>
                {THEMES.map((theme) => (
                  <label key={theme.key} className={styles.themeCard}>
                    <input type="radio" name="theme" value={theme.key} defaultChecked={profile.theme === theme.key} />
                    <span className={styles.swatch} data-theme={theme.key} aria-hidden />
                    {theme.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </section>
        </div>
      </div>
    </form>
  );
}
