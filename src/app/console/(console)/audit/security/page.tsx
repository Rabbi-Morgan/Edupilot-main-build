// /console/audit/security — Owner security (Figma P05 side menu; no frame of its own, DESIGN-GAPS):
// every console account, its two-step sign-in, open sessions and lock, and the last 30 days of
// sign-ins. Lost phone: npm run console:owner -- email "Name" --reset-two-step.
import type { Metadata } from "next";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { ownerSecurity } from "@/features/platform/audit-log";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Owner security · Platform Console" };
export const dynamic = "force-dynamic";

export default async function OwnerSecurityPage() {
  const owner = await requireOwner();
  const now = new Date();
  const data = await ownerSecurity(owner, now);
  return (
    <div className={styles.page}>
      <PageHeader title="Owner security" subtitle="Console accounts, two-step sign-in and recent sign-ins.">
        <FilterChips label="Platform audit" items={[{ href: "/console/audit", label: "Console actions" }, { href: "/console/audit/security", label: "Owner security", active: true }]} />
      </PageHeader>
      <div className={`${styles.card} ${styles.tableWrap}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Account</th>
              <th scope="col">Role</th>
              <th scope="col">Two-step sign-in</th>
              <th scope="col">Recovery codes</th>
              <th scope="col">Signed in</th>
              <th scope="col">Last sign-in</th>
            </tr>
          </thead>
          <tbody>
            {data.owners.map((o) => (
              <tr key={o.id}>
                <td>
                  <div className={styles.strong}>{o.fullName}</div>
                  <div className={styles.muted}>{o.email}</div>
                </td>
                <td>{o.role === "owner" ? "Owner" : "Support"}</td>
                <td>
                  {o.locked ? (
                    <StatusChip tone="danger">Locked</StatusChip>
                  ) : o.totpEnabledAt ? (
                    <StatusChip tone="success">On</StatusChip>
                  ) : (
                    <StatusChip tone="warning">{o.hasPassword ? "Not set up" : "Invited"}</StatusChip>
                  )}
                </td>
                <td className={styles.number}>{o.totpEnabledAt ? o.codesLeft : "—"}</td>
                <td className={styles.number}>{o.sessions} {o.sessions === 1 ? "device" : "devices"}</td>
                <td>{o.lastSignInAt ? formatWhen(o.lastSignInAt, now) : "Never"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="signins-title">
        <h2 id="signins-title" className={styles.cardTitle}>Sign-ins and account changes, last 30 days</h2>
        {data.events.length === 0 ? (
          <p className={styles.itemLine}>None.</p>
        ) : (
          data.events.map((e) => (
            <div key={e.id} className={styles.itemCard}>
              <div className={styles.itemTop}>
                <span className={styles.itemTitle}>{e.summary}</span>
                <StatusChip tone={e.result === "Blocked" ? "danger" : "success"}>{e.result}</StatusChip>
              </div>
              <span className={styles.muted}>{e.actor} · {formatWhen(e.at, now)}</span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
