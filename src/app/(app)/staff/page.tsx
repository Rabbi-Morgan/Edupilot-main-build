// /staff — Figma A19.1 Staff list (2138:274): counts per category, category chips, table.
// Search and 50 per page are additions for large schools (docs/DESIGN-GAPS.md).
// Pay details are not shown here (payroll is a later sprint). "Export" is not built yet
// (docs/BACKLOG.md).
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { categoryLabel, STAFF_CATEGORIES, statusLabel } from "@/features/staff/categories";
import { listStaff, STAFF_PAGE_SIZE } from "@/features/staff/service";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Staff · Edupilot" };

const STATUS_TONE: Record<string, ChipTone> = { active: "success", on_leave: "warning", left: "neutral" };

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const actor = await requirePermission("staff.manage");
  const params = await searchParams;
  const show = params.category;
  const category = typeof show === "string" && STAFF_CATEGORIES.some((c) => c.key === show) ? show : "";
  const search = typeof params.q === "string" ? params.q : "";
  const list = await listStaff(actor, { category: category || undefined, search, page: Number(params.page) || 1 });
  const { rows, total, counts } = list;
  const first = list.matching === 0 ? 0 : (list.page - 1) * STAFF_PAGE_SIZE + 1;
  const last = Math.min(list.page * STAFF_PAGE_SIZE, list.matching);
  // Keeps the search and category; a new filter starts again at page 1.
  const href = (next: { category?: string; page?: number }) => {
    const query = new URLSearchParams();
    const c = next.category ?? category;
    if (c) query.set("category", c);
    if (search) query.set("q", search);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const text = query.toString();
    return text ? `/staff?${text}` : "/staff";
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Staff"
        subtitle="Everyone who works at the school, with or without a sign-in."
        actions={<ButtonLink href="/staff/new">Add staff</ButtonLink>}
      />
      <div className={styles.stats} style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <StatCard label="All staff" value={String(total)} />
        <StatCard label="Teaching" value={String(counts.teaching)} />
        <StatCard label="Administration" value={String(counts.administration)} />
        <StatCard label="Gate, drivers, support" value={String(counts.gate_security + counts.drivers_support)} />
      </div>
      <div className={styles.toolbar}>
        <form className={styles.search} role="search">
          <Input label="Search" name="q" type="search" defaultValue={search} placeholder="Search by name, position or phone" />
          {category && <input type="hidden" name="category" value={category} />}
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <FilterChips
          label="Filter staff"
          items={[
            { href: href({ category: "" }), label: "All", active: !category },
            ...STAFF_CATEGORIES.map((c) => ({ href: href({ category: c.key }), label: c.label, active: c.key === category })),
          ]}
        />
      </div>
      <Table
        caption="Staff"
        columns={[
          { key: "fullName", header: "Name" },
          { key: "category", header: "Category" },
          { key: "position", header: "Position" },
          { key: "phone", header: "Phone" },
          { key: "hasSignIn", header: "Sign-in" },
          { key: "status", header: "Status" },
        ]}
        rows={rows}
        rowKey={(s) => s.id}
        render={{
          fullName: (s) => (
            <Link href={`/staff/${s.id}`} className={styles.personName}>
              {s.fullName}
            </Link>
          ),
          category: (s) => categoryLabel(s.category),
          position: (s) => s.position || "—",
          phone: (s) => (s.phone ? formatPhone(s.phone) : "—"),
          hasSignIn: (s) => <StatusChip tone={s.hasSignIn ? "success" : "neutral"}>{s.hasSignIn ? "Yes" : "No"}</StatusChip>,
          status: (s) => <StatusChip tone={STATUS_TONE[s.status]}>{statusLabel(s.status)}</StatusChip>,
        }}
        empty={search || category ? "Nobody matches that search." : "No staff yet. Add the first one with “Add staff”."}
      />
      <div className={styles.pager}>
        <p className={styles.muted}>
          Showing {first} to {last} of {list.matching}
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
      <p className={styles.muted}>Pay details are not kept here yet; they come with payroll.</p>
    </div>
  );
}
