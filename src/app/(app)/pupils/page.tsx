// /pupils — Figma A05.1 Pupil directory (desktop 2042:74, mobile 2049:1870).
// Search by name or admission number, filter by level or "New this term", 50 per page.
// Filters live in the URL so a filtered list can be bookmarked.
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/Avatar/Avatar";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import { listPupils, PAGE_SIZE, type PupilListRow } from "@/features/pupils/pupils";
import styles from "@/features/pupils/ui/people.module.css";
import { ageInYears } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Pupils · Edupilot" };

const STATUS: Record<PupilListRow["status"], { tone: ChipTone; label: string }> = {
  active: { tone: "success", label: "Active" },
  new: { tone: "info", label: "New" },
  withdrawn: { tone: "neutral", label: "Withdrawn" },
  graduated: { tone: "neutral", label: "Graduated" },
};

const FILTERS = [
  { key: "", label: "All classes" },
  { key: "early_years", label: "Early years" },
  { key: "primary", label: "Primary" },
  { key: "junior_secondary", label: "Junior secondary" },
  { key: "senior_secondary", label: "Senior secondary" },
  { key: "new", label: "New this term" },
];

const photoUrl = (p: PupilListRow) => (p.hasPhoto ? `/pupils/${p.id}/photo` : null);
const genderAge = (p: PupilListRow) => `${p.gender === "female" ? "Female" : "Male"} · ${ageInYears(p.dateOfBirth)} years`;

export default async function PupilsPage({ searchParams }: PageProps<"/pupils">) {
  const actor = await requirePermission("pupils.view");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const filter = typeof params.show === "string" && FILTERS.some((f) => f.key === params.show) ? params.show : "";
  const page = Number(params.page) || 1;
  const list = await listPupils(actor, {
    search: q,
    level: filter && filter !== "new" ? filter : undefined,
    newThisTerm: filter === "new",
    page,
  });
  const canEdit = can(actor, "pupils.edit");

  const href = (next: { show?: string; page?: number }) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    const show = next.show ?? filter;
    if (show) query.set("show", show);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const s = query.toString();
    return s ? `/pupils?${s}` : "/pupils";
  };

  const first = list.total === 0 ? 0 : (list.page - 1) * PAGE_SIZE + 1;
  const last = Math.min(list.page * PAGE_SIZE, list.total);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Pupils and families"
        subtitle={`${list.total} pupil${list.total === 1 ? "" : "s"}${filter || q ? " found" : ` across ${list.armsInUse} class arm${list.armsInUse === 1 ? "" : "s"}`}.`}
        actions={
          canEdit && (
            <>
              <ButtonLink href="/pupils/import" variant="secondary">
                Import pupils
              </ButtonLink>
              <ButtonLink href="/pupils/new">Add pupil</ButtonLink>
            </>
          )
        }
      />

      <div className={styles.toolbar}>
        <form className={styles.search} role="search">
          <Input label="Search pupils" name="q" placeholder="Search by name or admission number" defaultValue={q} />
          {filter && <input type="hidden" name="show" value={filter} />}
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <FilterChips
          label="Filter pupils"
          items={FILTERS.map((f) => ({ href: href({ show: f.key, page: 1 }), label: f.label, active: f.key === filter }))}
        />
      </div>

      <div className={styles.desktopOnly}>
        <Table
          caption="Pupils"
          columns={[
            { key: "name", header: "Pupil" },
            { key: "className", header: "Class" },
            { key: "admissionNumber", header: "Admission no." },
            { key: "guardianName", header: "Guardian" },
            { key: "guardianPhone", header: "Phone" },
            { key: "status", header: "Status" },
          ]}
          rows={list.rows}
          rowKey={(p) => p.id}
          render={{
            name: (p) => (
              <Link href={`/pupils/${p.id}`} className={styles.person}>
                <Avatar name={p.name} size={32} photoUrl={photoUrl(p)} />
                <span>
                  <span className={styles.personName}>{p.name}</span>
                  <br />
                  <span className={styles.personMeta}>{genderAge(p)}</span>
                </span>
              </Link>
            ),
            className: (p) => p.className ?? "No class",
            admissionNumber: (p) => <span className={styles.mono}>{p.admissionNumber}</span>,
            guardianName: (p) => p.guardianName ?? "—",
            guardianPhone: (p) => (p.guardianPhone ? formatPhone(p.guardianPhone) : "—"),
            status: (p) => <StatusChip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusChip>,
          }}
          empty={q || filter ? "No pupils match." : "No pupils yet. Add one, or import a CSV file."}
        />
      </div>

      {/* Phones: one card per pupil (A05.m1). */}
      <ul className={`${styles.mobileOnly} ${styles.cardList}`}>
        {list.rows.length === 0 && <li className={styles.cardText}>No pupils match.</li>}
        {list.rows.map((p) => (
          <li key={p.id} className={styles.itemCard}>
            <div className={styles.itemTop}>
              <Link href={`/pupils/${p.id}`} className={styles.person}>
                <Avatar name={p.name} size={40} photoUrl={photoUrl(p)} />
                <span>
                  <span className={styles.personName}>{p.name}</span>
                  <br />
                  <span className={styles.personMeta}>
                    {p.className ?? "No class"} · {p.admissionNumber}
                  </span>
                </span>
              </Link>
              <StatusChip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusChip>
            </div>
          </li>
        ))}
      </ul>

      <div className={styles.pager}>
        <p className={styles.muted}>
          Showing {first} to {last} of {list.total}
        </p>
        <div className={styles.pagerButtons}>
          <ButtonLink
            href={href({ page: list.page - 1 })}
            variant="secondary"
            size="sm"
            className={list.page <= 1 ? styles.disabledLink : undefined}
            aria-disabled={list.page <= 1}
          >
            Previous
          </ButtonLink>
          <ButtonLink
            href={href({ page: list.page + 1 })}
            variant="secondary"
            size="sm"
            className={list.page >= list.pageCount ? styles.disabledLink : undefined}
            aria-disabled={list.page >= list.pageCount}
          >
            Next
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
