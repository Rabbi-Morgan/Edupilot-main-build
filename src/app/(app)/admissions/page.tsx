// /admissions — Figma A11.d1 Admissions pipeline (desktop 2055:74) and A11.m1 list (mobile
// 2055:385). Columns use the plan's statuses (owner's choice, S4): Received, Test scheduled,
// Admitted; Declined is a filter. Search and filter live in the URL.
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/Avatar/Avatar";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { listApplications, type ApplicationListRow } from "@/features/admissions/applications";
import { dayAndTime, shortDay } from "@/features/admissions/format";
import { isStatus, statusLabel, statusTone, STATUSES } from "@/features/admissions/statuses";
import own from "@/features/admissions/ui/admissions.module.css";
import { requirePermission } from "@/features/auth/current-user";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";

export const metadata: Metadata = { title: "Admissions · Edupilot" };

const BOARD = ["received", "test_scheduled", "admitted"] as const;
// A busy column shows its newest cards; the rest are one click away in the filtered list.
const PER_COLUMN = 25;

// "JSS 1 · 3 Dec" — the second part follows the stage, as in Figma.
function detail(a: ApplicationListRow): string {
  if (a.status === "test_scheduled" && a.testAt) return `${a.className} · test ${dayAndTime(a.testAt)}`;
  if ((a.status === "admitted" || a.status === "declined") && a.decidedAt) {
    return `${a.className} · ${a.status} ${shortDay(a.decidedAt)}`;
  }
  return `${a.className} · applied ${shortDay(a.createdAt)}${a.source === "online" ? " · online" : ""}`;
}

export default async function AdmissionsPage({ searchParams }: PageProps<"/admissions">) {
  const actor = await requirePermission("admissions.view");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const status = typeof params.status === "string" && isStatus(params.status) ? params.status : "";
  const list = await listApplications(actor, { search: q, status });
  const open = list.counts.received + list.counts.test_scheduled;

  const href = (next: string) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (next) query.set("status", next);
    const s = query.toString();
    return s ? `/admissions?${s}` : "/admissions";
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Admissions"
        subtitle={`${open} open application${open === 1 ? "" : "s"}.`}
        actions={
          <>
            {can(actor, "school.manage") && (
              <ButtonLink href="/setup/admissions" variant="secondary">
                Share application link
              </ButtonLink>
            )}
            {can(actor, "admissions.manage") && <ButtonLink href="/admissions/new">New application</ButtonLink>}
          </>
        }
      />

      <div className={styles.toolbar}>
        <form className={styles.search} role="search">
          <Input label="Search applications" name="q" placeholder="Search by name, reference or phone" defaultValue={q} />
          {status && <input type="hidden" name="status" value={status} />}
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <FilterChips
          label="Filter by status"
          items={[
            { href: href(""), label: "All", active: !status },
            ...STATUSES.map((s) => ({ href: href(s.key), label: `${s.label} (${list.counts[s.key]})`, active: s.key === status })),
          ]}
        />
      </div>

      {/* Desktop with no status filter: the pipeline board (A11.d1). */}
      {!status && (
        <div className={own.board}>
          {BOARD.map((key) => {
            const cards = list.rows.filter((a) => a.status === key);
            return (
              <section key={key} className={own.column} aria-label={statusLabel(key)}>
                <h2 className={own.columnHead}>
                  {statusLabel(key)}
                  <StatusChip tone={statusTone(key)}>{String(cards.length)}</StatusChip>
                </h2>
                {cards.length === 0 && <p className={own.empty}>None</p>}
                {cards.slice(0, PER_COLUMN).map((a) => (
                  <Link key={a.id} href={`/admissions/${a.id}`} className={own.appCard}>
                    <span className={own.appName}>{a.name}</span>
                    <span className={own.appMeta}>{detail(a)}</span>
                  </Link>
                ))}
                {cards.length > PER_COLUMN && (
                  <Link href={href(key)} className={own.empty}>
                    See all {cards.length}
                  </Link>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Phones always, and desktop when a status is picked: one card per application (A11.m1). */}
      <ul className={status ? own.list : `${styles.mobileOnly} ${styles.cardList}`}>
        {list.rows.length === 0 && (
          <li className={styles.cardText}>
            {q || status ? "No applications match." : "No applications yet. Press “New application”, or share the online form."}
          </li>
        )}
        {list.rows.map((a) => (
          <li key={a.id} className={styles.itemCard}>
            <div className={styles.itemTop}>
              <Link href={`/admissions/${a.id}`} className={styles.person}>
                <Avatar name={a.name} size={40} />
                <span>
                  <span className={styles.personName}>{a.name}</span>
                  <br />
                  <span className={styles.personMeta}>{detail(a)}</span>
                </span>
              </Link>
              <StatusChip tone={statusTone(a.status)}>{statusLabel(a.status)}</StatusChip>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
