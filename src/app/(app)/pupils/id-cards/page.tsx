// /pupils/id-cards — Pupil ID cards (Figma A05.6 2137:1017, phone A05.m6 2137:1508). Pick the
// school's design; print one card or a whole class. Printing issues the pupil's own gate QR
// (PUPIL:…) and logs the print. A lost card is cancelled and a new one issued.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { printCardsAction, reportLostAction, saveDesignAction } from "@/features/id-cards/actions";
import { CARD_DESIGNS, CARD_STATUS_LABEL, type CardStatus } from "@/features/id-cards/rules";
import { getIdCardsPage, mayUseIdCards, type PupilCard } from "@/features/id-cards/service";
import { IdCard } from "@/features/id-cards/ui/IdCard";
import styles from "@/features/id-cards/ui/id-cards-page.module.css";
import { listArmChoices } from "@/features/pupils/pupils";

export const metadata: Metadata = { title: "Pupil ID cards · Edupilot" };

const STATUS_TONE: Record<CardStatus, ChipTone> = { printed: "success", not_printed: "neutral", reissued: "info" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function IdCardsPage({ searchParams }: PageProps<"/pupils/id-cards">) {
  const actor = await requirePermission("pupils.edit");
  if (!mayUseIdCards(actor)) redirect("/no-access");
  const params = await searchParams;
  const arms = await listArmChoices(actor);
  const armId = one(params.arm) ?? arms[0]?.id;
  const data = await getIdCardsPage(actor, armId);
  const arm = arms.find((a) => a.id === armId);
  const noPhoto = data.cards.filter((c) => !c.photoUrl).length;
  const sample = { name: "Amina Okafor", initials: "AO", schoolId: "WIS/2022/0412", className: "Primary 4A", photoUrl: null, qrSvg: data.sampleQr };

  return (
    <div className={styles.page} data-theme={data.school.theme}>
      <PageHeader
        title="Pupil ID cards"
        subtitle="Pick one design for the school. Each card carries the pupil photo and gate QR code."
        actions={
          <>
            {arm && data.cards.length > 0 && (
              <form action={printCardsAction}>
                <input type="hidden" name="arm" value={arm.id} />
                <Button type="submit" variant="secondary">
                  Print class
                </Button>
              </form>
            )}
            <Button type="submit" form="card-design">
              Save design
            </Button>
          </>
        }
      />
      {one(params.error) && <AlertBanner tone="danger" title={one(params.error)!} />}
      {one(params.saved) && <AlertBanner tone="success" title="Design saved. Every card now prints in it." />}
      {one(params.lost) && <AlertBanner tone="success" title="The lost card no longer opens the gate. Print the new card." />}

      <form id="card-design" action={saveDesignAction}>
        <input type="hidden" name="arm" value={armId ?? ""} />
        <fieldset className={styles.designs}>
          <legend className={styles.sectionTitle}>School design</legend>
          {CARD_DESIGNS.map((d) => (
            <label key={d.key} className={styles.design}>
              <input type="radio" name="design" value={d.key} defaultChecked={d.key === data.design} className={styles.radio} />
              <span className={styles.preview} aria-hidden>
                <IdCard design={d.key} side="front" school={data.school} pupil={sample} />
              </span>
              <span className={styles.designName}>{d.label}</span>
              <span className={styles.designHint}>{d.hint}</span>
              <span className={styles.inUse}>
                <StatusChip tone={d.key === data.design ? "brand" : "neutral"}>{d.key === data.design ? "In use" : "Preview"}</StatusChip>
              </span>
            </label>
          ))}
        </fieldset>
      </form>

      {noPhoto > 0 && (
        <AlertBanner tone="warning" title={`${noPhoto} ${noPhoto === 1 ? "pupil has" : "pupils have"} no photo`}>
          Their cards print with initials until a photo is added in the pupil record.
        </AlertBanner>
      )}

      <form className={styles.classPicker} role="search">
        <Select label="Class" name="arm" options={arms.map((a) => ({ value: a.id, label: a.label }))} defaultValue={armId} />
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </form>

      {arm && <h2 className={styles.sectionTitle}>{arm.label}</h2>}
      {arms.length === 0 && <p>Add classes in Setup first.</p>}
      {arm && data.cards.length === 0 && <p>No pupils at school in {arm.label}.</p>}
      {data.cards.length > 0 && (
        <Table<PupilCard, "photo" | "card" | "actions">
          caption={`${arm?.label} ID cards`}
          columns={[
            { key: "name", header: "Pupil" },
            { key: "schoolId", header: "School ID", width: 150 },
            { key: "photo", header: "Photo", width: 110 },
            { key: "card", header: "Card", width: 150 },
            { key: "actions", header: "", width: 220 },
          ]}
          rows={data.cards}
          rowKey={(c) => c.pupilId}
          render={{
            name: (c) => <strong>{c.name}</strong>,
            schoolId: (c) => <strong>{c.schoolId}</strong>,
            photo: (c) => <StatusChip tone={c.photoUrl ? "success" : "warning"}>{c.photoUrl ? "Added" : "Missing"}</StatusChip>,
            card: (c) => <StatusChip tone={STATUS_TONE[c.status]}>{CARD_STATUS_LABEL[c.status]}</StatusChip>,
            actions: (c) => (
              <div className={styles.rowActions}>
                {!c.photoUrl && (
                  <Link href={`/pupils/${c.pupilId}/edit`} className={styles.link}>
                    Add photo
                  </Link>
                )}
                <form action={printCardsAction}>
                  <input type="hidden" name="arm" value={armId} />
                  <input type="hidden" name="pupil" value={c.pupilId} />
                  <Button type="submit" variant={c.status === "not_printed" ? "secondary" : "ghost"} size="sm">
                    {c.status === "not_printed" ? "Print" : "Reprint"}
                  </Button>
                </form>
                {c.status !== "not_printed" && (
                  <form action={reportLostAction}>
                    <input type="hidden" name="arm" value={armId} />
                    <input type="hidden" name="pupil" value={c.pupilId} />
                    <Button type="submit" variant="ghost" size="sm">
                      Report lost
                    </Button>
                  </form>
                )}
              </div>
            ),
          }}
        />
      )}
    </div>
  );
}
