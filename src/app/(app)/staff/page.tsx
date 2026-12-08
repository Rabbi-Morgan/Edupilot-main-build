// /staff — Figma A19.1 Staff list (2138:274): counts per category, category chips, table.
// Pay details are not shown here (payroll is a later sprint). "Export" is not built yet
// (docs/BACKLOG.md).
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { categoryLabel, STAFF_CATEGORIES, statusLabel } from "@/features/staff/categories";
import { listStaff } from "@/features/staff/service";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Staff · Edupilot" };

const STATUS_TONE: Record<string, ChipTone> = { active: "success", on_leave: "warning", left: "neutral" };

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const actor = await requirePermission("staff.manage");
  const show = (await searchParams).category;
  const category = typeof show === "string" && STAFF_CATEGORIES.some((c) => c.key === show) ? show : "";
  const { rows, total, counts } = await listStaff(actor, { category: category || undefined });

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
      <FilterChips
        label="Filter staff"
        items={[
          { href: "/staff", label: "All", active: !category },
          ...STAFF_CATEGORIES.map((c) => ({ href: `/staff?category=${c.key}`, label: c.label, active: c.key === category })),
        ]}
      />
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
        empty="No staff yet. Add the first one with “Add staff”."
      />
      <p className={styles.muted}>Pay details are not kept here yet; they come with payroll.</p>
    </div>
  );
}
