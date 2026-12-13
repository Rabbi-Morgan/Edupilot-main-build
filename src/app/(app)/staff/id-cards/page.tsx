// /staff/id-cards — Staff ID cards (S23, owner's choice). Same designs as Pupil ID cards (the
// school's design is chosen there), with "Staff", the position and the Staff ID. No Figma frame:
// built like A05.6 (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { CARD_DESIGNS, CARD_STATUS_LABEL, mayUseStaffCards, type CardStatus } from "@/features/id-cards/rules";
import { printStaffCardsAction, reportStaffLostAction } from "@/features/id-cards/staff-actions";
import { getStaffCardsPage, type StaffCard } from "@/features/id-cards/staff-cards";
import styles from "@/features/id-cards/ui/id-cards-page.module.css";

export const metadata: Metadata = { title: "Staff ID cards · Edupilot" };

const STATUS_TONE: Record<CardStatus, ChipTone> = { printed: "success", not_printed: "neutral", reissued: "info" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function StaffIdCardsPage({ searchParams }: PageProps<"/staff/id-cards">) {
  const actor = await requirePermission("staff.manage");
  if (!mayUseStaffCards(actor)) redirect("/no-access");
  const params = await searchParams;
  const data = await getStaffCardsPage(actor);
  const noPhoto = data.cards.filter((c) => !c.photoUrl).length;
  const design = CARD_DESIGNS.find((d) => d.key === data.design)?.label ?? "";
  return (
    <div className={styles.page}>
      <PageHeader
        title="Staff ID cards"
        subtitle={`Printed in the school's design (${design}), with the staff photo, position and Staff ID.`}
        actions={
          data.cards.length > 0 && (
            <form action={printStaffCardsAction}>
              <Button type="submit" variant="secondary">
                Print all
              </Button>
            </form>
          )
        }
      />
      {one(params.error) && <AlertBanner tone="danger" title={one(params.error)!} />}
      {one(params.lost) && <AlertBanner tone="success" title="The lost card is cancelled. Print the new card." />}
      {noPhoto > 0 && (
        <AlertBanner tone="warning" title={`${noPhoto} staff ${noPhoto === 1 ? "member has" : "members have"} no photo`}>
          Their cards print with initials until a photo is added on the staff record.
        </AlertBanner>
      )}
      {data.cards.length === 0 && <p>No staff yet. Add staff first.</p>}
      {data.cards.length > 0 && (
        <Table<StaffCard, "photo" | "card" | "actions">
          caption="Staff ID cards"
          columns={[
            { key: "name", header: "Staff" },
            { key: "className", header: "Position" },
            { key: "schoolId", header: "Staff ID", width: 140 },
            { key: "photo", header: "Photo", width: 110 },
            { key: "card", header: "Card", width: 150 },
            { key: "actions", header: "", width: 220 },
          ]}
          rows={data.cards}
          rowKey={(c) => c.staffId}
          render={{
            name: (c) => <strong>{c.name}</strong>,
            photo: (c) => <StatusChip tone={c.photoUrl ? "success" : "warning"}>{c.photoUrl ? "Added" : "Missing"}</StatusChip>,
            card: (c) => <StatusChip tone={STATUS_TONE[c.status]}>{CARD_STATUS_LABEL[c.status]}</StatusChip>,
            actions: (c) => (
              <div className={styles.rowActions}>
                {!c.photoUrl && (
                  <Link href={`/staff/${c.staffId}`} className={styles.link}>
                    Add photo
                  </Link>
                )}
                <form action={printStaffCardsAction}>
                  <input type="hidden" name="staff" value={c.staffId} />
                  <Button type="submit" variant={c.status === "not_printed" ? "secondary" : "ghost"} size="sm">
                    {c.status === "not_printed" ? "Print" : "Reprint"}
                  </Button>
                </form>
                {c.status !== "not_printed" && (
                  <form action={reportStaffLostAction}>
                    <input type="hidden" name="staff" value={c.staffId} />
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
