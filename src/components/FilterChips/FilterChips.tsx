// Usage:
//   <FilterChips label="Filter by group" items={[
//     { href: "?group=", label: "All roles", active: true },
//     { href: "?group=director", label: "Director" },
//   ]} />
// Links that change the page's filter (kept in the URL, so filtered views can be shared).
// Figma: the chip row above the Users and Audit log tables (2040:74, 2040:683): Status
// Chip shapes, brand tone when selected, neutral otherwise.
import Link from "next/link";
import styles from "./FilterChips.module.css";

export type FilterChip = { href: string; label: string; active?: boolean };

export function FilterChips({ items, label }: { items: FilterChip[]; label: string }) {
  return (
    <nav aria-label={label} className={styles.row}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`${styles.chip} ${item.active ? styles.active : ""}`}
          aria-current={item.active ? "true" : undefined}
        >
          <span className={styles.dot} aria-hidden="true" />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
