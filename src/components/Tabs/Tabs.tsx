// Usage:
//   <Tabs label="Users and access" items={[
//     { href: "/access/users", label: "Users", active: true },
//     { href: "/access/audit", label: "Audit log" },
//   ]} />
// Each tab is a link to its own page, so tabs work without JavaScript and can be bookmarked.
// Figma: Tab pattern on A08 (2030:126) and A04 (2040:74): active tab has a 2 px brand
// underline and brand text; inactive tabs are secondary text.
import Link from "next/link";
import styles from "./Tabs.module.css";

export type TabItem = { href: string; label: string; active?: boolean };

export function Tabs({ items, label }: { items: TabItem[]; label: string }) {
  return (
    <nav aria-label={label} className={styles.tabs}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`${styles.tab} ${item.active ? styles.active : ""}`}
          aria-current={item.active ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
