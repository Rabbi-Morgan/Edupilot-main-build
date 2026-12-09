// /results/links/new — create result links for a class (Figma A07.16 2121:3971): the class, the
// day the links stop working, and the second check explained. One link per active pupil.
// Figma shows "Second check" as a field; the check is always the last four digits of a
// guardian's phone (brief 15.3), so it is explained, not typed (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Input } from "@/components/Input/Input";
import { Select } from "@/components/Select/Select";
import { requireActor } from "@/features/auth/current-user";
import { addDays } from "@/features/fees/money";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { createResultLinksAction } from "@/features/result-links/actions";
import { resultLinkFormChoices } from "@/features/result-links/links";
import { DEFAULT_LINK_DAYS, MAX_DIGIT_ATTEMPTS } from "@/features/result-links/rules";

export const metadata: Metadata = { title: "Create result links · Edupilot" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

export default async function NewResultLinksPage({ searchParams }: PageProps<"/results/links/new">) {
  const actor = await requireActor();
  if (!can(actor, "result_links.manage")) redirect("/no-access");
  const data = await resultLinkFormChoices(actor, one((await searchParams).term));
  return (
    <div className={styles.page}>
      <PageHeader title="Create result links" subtitle={data.term.label} />
      <section className={styles.card}>
        <ActionForm action={createResultLinksAction} submitLabel="Create links" pendingLabel="Creating…">
          <input type="hidden" name="termId" value={data.term.id} />
          <Select label="Class" name="armId" required placeholder="Choose a class" options={data.arms} />
          <Input label="Expires on" name="expiresOn" type="date" required min={data.today} defaultValue={addDays(data.today, DEFAULT_LINK_DAYS)} helper="Links stop working after this date." />
          <p className={styles.cardText}>
            <strong>Second check:</strong> the parent types the last four digits of a guardian&apos;s phone number on record. The link locks after {MAX_DIGIT_ATTEMPTS} wrong attempts.
          </p>
        </ActionForm>
      </section>
      <AlertBanner tone="info" title="Fee check">
        Pupils with unpaid school fees after the fee block date see a fee notice instead of the report.
      </AlertBanner>
    </div>
  );
}
