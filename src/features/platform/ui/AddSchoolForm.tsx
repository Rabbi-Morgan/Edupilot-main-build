"use client";
// Figma P01.1 to P01.5 Add school: 1 School, 2 Licence, 3 Administrator, 4 Import data, then
// Review and create. One form: every step's fields stay on the page (the other steps are hidden),
// so files chosen earlier are still there at the end. Continue checks the step on the server;
// nothing is saved until Create school, which checks every step again and saves it all in one go.
// After saving, the invitation link is shown once, so it can be passed on if email is not set up.
import Link from "next/link";
import { startTransition, useActionState, useRef, useState } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { formatDay } from "@/lib/format";
import { checkAddSchoolStepAction, createSchoolAction, type AddSchoolState, type StepCheck } from "../actions";
import styles from "./console.module.css";

// Same rule as slugFromName in schools.ts (that file is server-only).
const suggest = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");

const STEPS = ["School", "Licence", "Administrator", "Import data"];
const SUBTITLES = [
  "Step 1 of 4. School details and branding.",
  "Step 2 of 4. Licence and billing for the new school.",
  "Step 3 of 4. First Administrator and invitation.",
  "Step 4 of 4. Import existing records.",
  "Check everything before the school is created.",
];
const STATUS: { tone: ChipTone; label: string; text: string }[] = [
  { tone: "info", label: "Draft", text: "Nothing is saved to the school until you press Create school." },
  { tone: "info", label: "Draft", text: "The licence is saved with the school. Renewals and reminders come later." },
  { tone: "warning", label: "Invitation not sent", text: "The link is single-use and expires 30 days after it is sent. The Administrator sets their own password." },
  { tone: "info", label: "Optional", text: "You can skip this step. The Administrator imports the file from Pupils → Import once classes are set up." },
  { tone: "success", label: "Ready", text: "Creating the school sends the Administrator invitation and starts the licence." },
];

const naira = (value: string) => (value.trim() ? `₦${Number(value.replace(/[₦\s,]/g, "")).toLocaleString("en-NG")}` : "₦0");

type Props = {
  levels: string[];
  licenceKinds: { key: string; label: string }[];
  templateHref: string;
  // S26: "edu-pilot.net", to show the school's full address. Absent with one address.
  rootDomain?: string;
};

export function AddSchoolForm({ levels, licenceKinds, templateHref, rootDomain }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, create, creating] = useActionState<AddSchoolState, FormData>(createSchoolAction, {});
  // 0 to 3 are the four steps, 4 is Review and create.
  const [step, setStep] = useState(0);
  const [checking, setChecking] = useState(false);
  const [stepError, setStepError] = useState<string>();
  const [pupilFile, setPupilFile] = useState<StepCheck["pupilFile"]>();
  const [values, setValues] = useState<Record<string, string>>({ licenceKind: "one_time" });
  const [slugTouched, setSlugTouched] = useState(false);

  const value = (key: string) => values[key] ?? "";
  const slug = slugTouched ? value("slug") : suggest(value("name"));
  const adminName = `${value("firstName")} ${value("lastName")}`.trim();

  function remember() {
    const form = formRef.current;
    if (!form) return;
    const next: Record<string, string> = {};
    new FormData(form).forEach((v, k) => {
      if (typeof v === "string") next[k] = v;
    });
    setValues(next);
  }

  async function next(skipImport = false) {
    const form = formRef.current;
    if (!form) return;
    if (!form.reportValidity()) return;
    if (skipImport) {
      const input = form.elements.namedItem("pupilFile") as HTMLInputElement | null;
      if (input) input.value = "";
      setPupilFile(undefined);
      setStep(4);
      return;
    }
    const data = new FormData(form);
    data.set("step", String(step + 1));
    setChecking(true);
    setStepError(undefined);
    const result = await checkAddSchoolStepAction(data);
    setChecking(false);
    if (!result.ok) return setStepError(result.error);
    if (step === 3) setPupilFile(result.pupilFile);
    setStep(step + 1);
  }

  function back() {
    setStepError(undefined);
    setStep(Math.max(0, step - 1));
  }

  if (state.added) {
    const a = state.added;
    return (
      <div className={styles.page}>
        <PageHeader title="Add school" subtitle="The school is created." />
        <div className={styles.split}>
          <div className={`${styles.card} ${styles.cardBody}`}>
            <h2 className={styles.cardTitle}>{a.name} is created</h2>
            <AlertBanner tone="success" title="Invitation sent">
              {a.adminEmail} can choose a password with the link in the email (username {a.username}). It works once, for 30 days.
            </AlertBanner>
            <p className={styles.itemLine}>If the email does not arrive, pass on this link yourself. It is shown only now:</p>
            <p className={styles.link}>{a.link}</p>
            <div className={styles.row}>
              <ButtonLink href={`/console/schools/${a.schoolId}`}>Open the school</ButtonLink>
              <ButtonLink href="/console/schools" variant="secondary">
                All schools
              </ButtonLink>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const primary =
    step === 4 ? (
      <Button type="submit" disabled={creating}>
        {creating ? "Creating…" : "Create school"}
      </Button>
    ) : (
      <Button type="button" onClick={() => next()} disabled={checking}>
        {checking ? "Checking…" : "Continue"}
      </Button>
    );
  const secondary =
    step === 0 ? (
      <ButtonLink href="/console/schools" variant="secondary">
        Cancel
      </ButtonLink>
    ) : step === 3 ? (
      <Button type="button" variant="secondary" onClick={() => next(true)}>
        Skip import
      </Button>
    ) : (
      <Button type="button" variant="secondary" onClick={back}>
        Back
      </Button>
    );
  const status = STATUS[step];
  const licenceLabel = licenceKinds.find((k) => k.key === value("licenceKind"))?.label ?? "";

  return (
    <form
      ref={formRef}
      className={styles.page}
      onChange={remember}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => create(data));
      }}
    >
      <PageHeader
        title={step === 4 ? "Review and create" : "Add school"}
        subtitle={SUBTITLES[step]}
        actions={
          <div className={styles.row}>
            {secondary}
            {primary}
          </div>
        }
      >
        <ol className={styles.steps} aria-label="Steps">
          {STEPS.map((label, i) => (
            <li key={label} className={`${styles.step} ${i === Math.min(step, 3) ? styles.stepOn : ""}`} aria-current={i === step ? "step" : undefined}>
              {i + 1} {label}
            </li>
          ))}
        </ol>
      </PageHeader>

      <div className={styles.split}>
        <div className={styles.side}>
          {(stepError || state.error) && (
            <AlertBanner tone="danger" title="Please check this step">
              {stepError ?? state.error}
            </AlertBanner>
          )}

          {/* 1 School (P01.1) */}
          <section hidden={step !== 0} className={`${styles.card} ${styles.cardBody}`}>
            <h2 className={styles.cardTitle}>School</h2>
            <div className={styles.fields}>
              <Input label="School name" name="name" placeholder="Greenfield Academy" helper="Shown on report cards and the sign-in page." required className={styles.full} />
              <Input label="School ID prefix" name="idPrefix" placeholder="GFA" helper="Starts every School ID, e.g. GFA/2027/0001." required maxLength={6} />
              <Input
                label="Web address"
                name="slug"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setValues((v) => ({ ...v, slug: e.target.value.toLowerCase() }));
                }}
                helper={rootDomain ? `The school's own address: ${slug || "<address>"}.${rootDomain}` : "Also the online application form: /apply/<address>."}
                required
              />
              <Select label="Level" name="level" placeholder="Choose the level" options={levels.map((l) => ({ value: l, label: l }))} required />
              <Input label="Pupils expected" name="pupilsExpected" inputMode="numeric" placeholder="420" />
              <Input label="Town" name="town" placeholder="Lagos" />
              <Input label="Phone" name="phone" type="tel" placeholder="+234 801 000 0000" />
              <label className={`${styles.fileField} ${styles.full}`}>
                <span className={styles.fileLabel}>School logo</span>
                <input type="file" name="logo" accept="image/png,image/jpeg" />
                <span className={styles.muted}>PNG or JPG, at least 300 × 300 px. The Administrator can change it later in school setup.</span>
              </label>
            </div>
          </section>

          {/* 2 Licence (P01.2) */}
          <section hidden={step !== 1} className={`${styles.card} ${styles.cardBody}`}>
            <h2 className={styles.cardTitle}>Licence</h2>
            <div className={styles.fields}>
              <Input label="School" value={value("name")} readOnly className={styles.full} />
              <Input label="Web address" value={slug} readOnly helper="The school signs in here." className={styles.full} />
              <Select label="Licence" name="licenceKind" options={licenceKinds.map((k) => ({ value: k.key, label: k.label }))} defaultValue="one_time" />
              <Input label="Year one ends" name="yearOneEndsOn" type="date" required={step >= 1} />
              <Input label="Licence fee" name="licenceFee" inputMode="numeric" placeholder="₦ 650,000" helper="Whole naira." />
              <Input label="Annual maintenance from year two" name="maintenanceFee" inputMode="numeric" placeholder="₦ 120,000" />
            </div>
            <AlertBanner title="Saved with the school">Paid dates, renewal reminders and invoices for licences come with Licences (P02).</AlertBanner>
          </section>

          {/* 3 Administrator (P01.3) */}
          <section hidden={step !== 2} className={`${styles.card} ${styles.cardBody}`}>
            <h2 className={styles.cardTitle}>Administrator</h2>
            <div className={styles.fields}>
              <Input label="First name" name="firstName" placeholder="Ngozi" autoComplete="off" required={step >= 2} />
              <Input label="Last name" name="lastName" placeholder="Eze" autoComplete="off" required={step >= 2} />
              <Input
                label="Email address"
                name="adminEmail"
                type="email"
                placeholder="ngozi.eze@greenfield.edu.ng"
                helper="The invitation link is sent here."
                autoComplete="off"
                required={step >= 2}
                className={styles.full}
              />
              <Input label="Phone" name="adminPhone" type="tel" placeholder="+234 802 000 0000" autoComplete="off" />
              <Input label="Username" name="username" placeholder="ngozi.eze" helper="Leave empty to make one from the email." autoComplete="off" />
            </div>
          </section>

          {/* 4 Import data (P01.4) */}
          <section hidden={step !== 3} className={`${styles.card} ${styles.cardBody}`}>
            <h2 className={styles.cardTitle}>Import data</h2>
            <label className={styles.drop}>
              <span className={styles.dropTitle}>Choose the school&apos;s Excel or CSV file</span>
              <span className={styles.muted}>Pupils and parents, up to 2,000 rows. XLSX or CSV, up to 10 MB.</span>
              <input type="file" name="pupilFile" accept=".xlsx,.csv" />
            </label>
            <dl className={styles.summary}>
              <dt>Import mode</dt>
              <dd>Check now, import later</dd>
              <dt>Duplicate rule</dt>
              <dd>Skip existing admission numbers</dd>
            </dl>
            <p className={styles.itemLine}>
              <a href={templateHref}>Download the Edupilot import template</a>. Columns: admission number, name, class, parent name, parent email, parent phone and more.
            </p>
          </section>

          {/* Review and create (P01.5) */}
          <section hidden={step !== 4} className={`${styles.card} ${styles.cardBody}`}>
            <h2 className={styles.cardTitle}>Review</h2>
            <dl className={styles.review}>
              <dt>School</dt>
              <dd>
                {value("name")}, {value("idPrefix").toUpperCase()}
              </dd>
              <dt>Web address</dt>
              <dd>{rootDomain ? `${slug}.${rootDomain}` : slug}</dd>
              <dt>Level</dt>
              <dd>
                {value("level")}
                {value("pupilsExpected") ? `, ${value("pupilsExpected")} pupils expected` : ""}
              </dd>
              <dt>Licence</dt>
              <dd>
                {licenceLabel}, year one ends {formatDay(value("yearOneEndsOn"))}. Fee {naira(value("licenceFee"))}, maintenance {naira(value("maintenanceFee"))}
              </dd>
              <dt>Administrator</dt>
              <dd>{adminName}, invitation sent on creation</dd>
              <dt>Import</dt>
              <dd>
                {pupilFile
                  ? `${pupilFile.name}, ${pupilFile.rowsReady} ${pupilFile.rowsReady === 1 ? "row" : "rows"} ready${pupilFile.rowsToFix ? `, ${pupilFile.rowsToFix} to fix` : ""}`
                  : "Skipped"}
              </dd>
            </dl>
            {pupilFile && pupilFile.problems.length > 0 && (
              <AlertBanner tone="warning" title="Rows that need fixing before the import">
                {pupilFile.problems.map((p) => `Row ${p.row}: ${p.problem}`).join(". ")}.
              </AlertBanner>
            )}
          </section>
        </div>

        <div className={styles.side}>
          <div className={`${styles.card} ${styles.cardBody}`}>
            <h2 className={styles.cardTitle}>Summary</h2>
            <dl className={styles.summary}>
              <dt>School</dt>
              <dd>{value("name").trim() || "Not set"}</dd>
              <dt>Level</dt>
              <dd>{value("level") || "Not set"}</dd>
              <dt>Pupils expected</dt>
              <dd>{value("pupilsExpected") || "Not set"}</dd>
              <dt>Administrator</dt>
              <dd>{adminName || (step < 2 ? "Invited in step 3" : "Not set")}</dd>
            </dl>
          </div>
          <div className={`${styles.card} ${styles.cardBody}`}>
            <h2 className={styles.cardTitle}>Status</h2>
            <div>
              <StatusChip tone={status.tone}>{status.label}</StatusChip>
            </div>
            <p className={styles.itemLine}>{status.text}</p>
          </div>
          {step === 0 && (
            <Link href="/console/schools/import" className={styles.muted}>
              Adding many schools? Import them from a file.
            </Link>
          )}
        </div>
      </div>
    </form>
  );
}
