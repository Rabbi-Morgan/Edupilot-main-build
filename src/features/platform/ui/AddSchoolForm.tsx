"use client";
// Figma P01.2 Add school (2071:131). Steps 1 School and 3 Administrator on one page; step 2
// Licence and step 4 Import data are not built yet (DESIGN-GAPS), so their chips are greyed.
// The web address is suggested from the name until the owner types one. After saving, the
// invitation link is shown once, so it can be passed on if email is not set up yet.
import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Input } from "@/components/Input/Input";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { addSchoolAction, type AddSchoolState } from "../actions";
import styles from "./console.module.css";

// Same rule as slugFromName in schools.ts (that file is server-only).
const suggest = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");

export function AddSchoolForm() {
  const [state, run, pending] = useActionState<AddSchoolState, FormData>(addSchoolAction, {});
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [adminName, setAdminName] = useState("");
  const shownSlug = slugTouched ? slug : suggest(name);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => run(data));
  }

  if (state.added) {
    const a = state.added;
    return (
      <div className={styles.split}>
        <div className={`${styles.card} ${styles.cardBody}`}>
          <h2 className={styles.cardTitle}>{a.name} is added</h2>
          <AlertBanner tone="success" title="Invitation sent">
            {a.adminEmail} can choose a password with the link in the email (username {a.username}). It works once, for 30 days.
          </AlertBanner>
          <p className={styles.itemLine}>If the email does not arrive, pass on this link yourself. It is shown only now:</p>
          <p className={styles.link}>{a.link}</p>
          <div className={styles.row}>
            <ButtonLink href={`/console/schools/${a.schoolId}`}>Open the school</ButtonLink>
            <ButtonLink href="/console/schools" variant="secondary">All schools</ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className={styles.split}>
      <div className={`${styles.card} ${styles.cardBody}`}>
        <h2 className={styles.cardTitle}>School</h2>
        <div className={styles.fields}>
          <Input label="School name" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Greenfield Academy" required className={styles.full} />
          <Input
            label="Web address"
            name="slug"
            value={shownSlug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
            helper="Lower-case letters, numbers and hyphens. Also the online application form: /apply/<address>."
            required
            className={styles.full}
          />
        </div>
        <h2 className={styles.cardTitle}>First Administrator</h2>
        <div className={styles.fields}>
          <Input label="Full name" name="adminName" value={adminName} onChange={(e) => setAdminName(e.target.value)} autoComplete="off" required />
          <Input label="Email" name="adminEmail" type="email" autoComplete="off" required />
        </div>
        <AlertBanner title="The invitation is sent on Add school">
          The Administrator chooses a password, then invites everyone else from Access → Users.
        </AlertBanner>
        {state.error && <p className={styles.error} role="alert">{state.error}</p>}
        <div className={styles.row}>
          <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add school"}</Button>
          <Link href="/console/schools" className={styles.muted}>Cancel</Link>
        </div>
      </div>

      <div className={styles.side}>
        <div className={`${styles.card} ${styles.cardBody}`}>
          <h2 className={styles.cardTitle}>Summary</h2>
          <dl className={styles.summary}>
            <dt>School</dt>
            <dd>{name.trim() || "—"}</dd>
            <dt>Web address</dt>
            <dd>{shownSlug || "—"}</dd>
            <dt>Administrator</dt>
            <dd>{adminName.trim() || "—"}</dd>
            <dt>Licence</dt>
            <dd>Not set up yet</dd>
          </dl>
        </div>
        <div className={`${styles.card} ${styles.cardBody}`}>
          <h2 className={styles.cardTitle}>Status</h2>
          <div>
            <StatusChip tone="info">Onboarding</StatusChip>
          </div>
          <p className={styles.itemLine}>The school becomes Active when its Administrator chooses a password.</p>
        </div>
      </div>
    </form>
  );
}
