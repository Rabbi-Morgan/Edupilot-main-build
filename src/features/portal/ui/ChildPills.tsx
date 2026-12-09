// The child switcher (Figma A09 Home: one pill per child, the current one filled). Plain links
// with ?child=, so it works without JavaScript and each child's page has its own address.
import Link from "next/link";
import type { Child } from "../children";
import styles from "./portal.module.css";

export function ChildPills({ items, current, path }: { items: Child[]; current: Child | null; path: string }) {
  if (items.length < 2) return null;
  return (
    <nav className={styles.pills} aria-label="Your children">
      {items.map((c) => {
        const on = c.id === current?.id;
        return (
          <Link key={c.id} href={`${path}?child=${c.id}`} className={`${styles.pill} ${on ? styles.pillOn : ""}`} aria-current={on ? "page" : undefined}>
            <span className={styles.pillInitial} aria-hidden="true">
              {c.firstName.slice(0, 1)}
            </span>
            {c.firstName}
          </Link>
        );
      })}
    </nav>
  );
}
