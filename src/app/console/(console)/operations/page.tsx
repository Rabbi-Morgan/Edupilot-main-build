// /console/operations — Figma P04 Operations and releases (2072:460), phone P04.m (2072:1054).
// Built from what the app records itself: a database check, the message tick (job_runs) and
// server errors (app_errors). Uptime, backups and releases live outside the app (the host and
// GitHub Actions), so those cards and the Releases table are not built (DESIGN-GAPS).
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { formatWhen } from "@/lib/format";
import { getOperations, type ServiceState } from "@/features/platform/operations";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";

export const metadata: Metadata = { title: "Operations · Platform Console" };
export const dynamic = "force-dynamic";

const STATE: Record<ServiceState, { label: string; tone: ChipTone }> = {
  ok: { label: "Operational", tone: "success" },
  delayed: { label: "Delayed", tone: "warning" },
  down: { label: "Down", tone: "danger" },
  off: { label: "Not set up", tone: "neutral" },
};

export default async function ConsoleOperationsPage() {
  const owner = await requireOwner();
  const now = new Date();
  const ops = await getOperations(owner, now);
  const database = ops.services[0];
  const problems = ops.services.filter((s) => s.state === "down" || s.state === "delayed");
  const working = ops.services.filter((s) => s.state === "ok").length;
  const notSetUp = ops.services.filter((s) => s.state === "off").length;

  return (
    <div className={styles.page}>
      <PageHeader title="Operations" subtitle="Service health for every school." />
      <div className={styles.stats}>
        <StatCard label="Database" value={database.state === "ok" ? "OK" : "Down"} delta={database.detail} deltaTone={database.state === "ok" ? "success" : "danger"} />
        <StatCard label="Errors, 24 hours" value={String(ops.errorsDay)} delta={ops.errorsDay ? "See the list below" : "None today"} deltaTone={ops.errorsDay ? "danger" : "success"} />
        <StatCard label="Errors, 7 days" value={String(ops.errorsWeek)} delta={`${ops.recentErrors.length} kinds`} deltaTone={ops.errorsWeek ? "neutral" : "success"} />
        <StatCard label="Services working" value={`${working} of ${ops.services.length}`} delta={problems.length ? "Need a look" : notSetUp ? `${notSetUp} not set up` : "All working"} deltaTone={problems.length ? "danger" : notSetUp ? "neutral" : "success"} />
      </div>
      {problems.map((p) => (
        <AlertBanner key={p.name} tone={p.state === "down" ? "danger" : "warning"} title={`${p.name}: ${STATE[p.state].label.toLowerCase()}`}>
          {p.detail}. Last checked {formatWhen(p.checkedAt, now)}.
        </AlertBanner>
      ))}

      <div className={styles.split}>
        <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="services-title">
          <h2 id="services-title" className={styles.cardTitle}>Services</h2>
          <div className={`${styles.card} ${styles.tableWrap} ${styles.desktopOnly}`}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Service</th>
                  <th scope="col">Status</th>
                  <th scope="col">Checked</th>
                </tr>
              </thead>
              <tbody>
                {ops.services.map((s) => (
                  <tr key={s.name}>
                    <td>
                      <div className={styles.strong}>{s.name}</div>
                      <div className={styles.muted}>{s.detail}</div>
                    </td>
                    <td><StatusChip tone={STATE[s.state].tone}>{STATE[s.state].label}</StatusChip></td>
                    <td>{s.checkedAt ? formatWhen(s.checkedAt, now) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.cards}>
            {ops.services.map((s) => (
              <div key={s.name} className={styles.itemCard}>
                <div className={styles.itemTop}>
                  <span className={styles.itemTitle}>{s.name}</span>
                  <StatusChip tone={STATE[s.state].tone}>{STATE[s.state].label}</StatusChip>
                </div>
                <span className={styles.itemLine}>{s.detail}</span>
                {s.checkedAt && <span className={styles.muted}>Checked {formatWhen(s.checkedAt, now)}</span>}
              </div>
            ))}
          </div>
        </section>

        <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="errors-title">
          <h2 id="errors-title" className={styles.cardTitle}>Server errors, last 7 days</h2>
          {ops.recentErrors.length === 0 ? (
            <p className={styles.itemLine}>No server errors this week.</p>
          ) : (
            ops.recentErrors.map((e) => (
              <div key={`${e.place}-${e.message}`} className={styles.itemCard}>
                <div className={styles.itemTop}>
                  <span className={styles.mono}>{e.place}</span>
                  <StatusChip tone="danger">{e.times === 1 ? "Once" : `${e.times} times`}</StatusChip>
                </div>
                <span className={styles.itemLine}>{e.message}</span>
                <span className={styles.muted}>Last {formatWhen(e.lastAt, now)}</span>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
