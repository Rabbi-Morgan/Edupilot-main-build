// /console/support — Figma P03 Support access (phone P03.m): sessions, a new request, and the
// session log. Support access is off for every school; the school's Administrator grants it in
// Access → Support access, and it ends by itself.
import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { changeSupportAction, requestSupportAction } from "@/features/platform/ops-actions";
import { requireOwner } from "@/features/platform/session";
import { listSchoolChoices, listSupport, supportLog } from "@/features/platform/support";
import { scopeLabel, SUPPORT_HOURS, SUPPORT_SCOPES, SUPPORT_STATE_LABEL, timeLeft, type SupportState } from "@/features/platform/support-rules";
import styles from "@/features/platform/ui/console.module.css";
import { formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Support access · Platform Console" };
export const dynamic = "force-dynamic";

const TONE: Record<SupportState, ChipTone> = { requested: "info", open: "warning", ended: "neutral", declined: "danger", cancelled: "neutral" };

export default async function SupportPage({ searchParams }: PageProps<"/console/support">) {
  const owner = await requireOwner();
  const params = await searchParams;
  const now = new Date();
  const showLog = params.show === "log";
  const activeOnly = params.show === "active";
  const [all, schools, log] = await Promise.all([listSupport(owner, now), listSchoolChoices(owner), showLog ? supportLog(owner) : Promise.resolve([])]);
  const rows = activeOnly ? all.filter((g) => g.state === "open" || g.state === "requested") : all;
  return (
    <div className={styles.page}>
      <PageHeader title="Support access" subtitle="Read-only access to a school, only with its Administrator's grant, and only for the hours asked." />
      <AlertBanner title="Off unless a school grants it">
        The school&apos;s Administrator decides in Access → Support access. Access ends by itself, and every page you open is recorded for the school to see.
      </AlertBanner>
      <FilterChips
        label="Show"
        items={[
          { href: "/console/support", label: "All sessions", active: !showLog && !activeOnly },
          { href: "/console/support?show=active", label: "Active grants", active: activeOnly },
          { href: "/console/support?show=log", label: "Session log", active: showLog },
        ]}
      />
      <div className={styles.split}>
        {showLog ? (
          <section className={`${styles.card} ${styles.tableWrap}`} aria-label="Session log">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">School</th>
                  <th scope="col">Who</th>
                  <th scope="col">Page</th>
                </tr>
              </thead>
              <tbody>
                {log.length === 0 && <tr><td colSpan={4} className={styles.empty}>No pages opened yet.</td></tr>}
                {log.map((v) => (
                  <tr key={v.id}>
                    <td>{formatWhen(v.viewedAt, now)}</td>
                    <td>{v.school}</td>
                    <td>{v.ownerName}</td>
                    <td>{v.page}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <section className={`${styles.card} ${styles.tableWrap}`} aria-label="Sessions">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">School</th>
                  <th scope="col">Scope</th>
                  <th scope="col">Status</th>
                  <th scope="col">Ends</th>
                  <th scope="col" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={5} className={styles.empty}>No support sessions.</td></tr>}
                {rows.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <div className={styles.strong}>{g.school}</div>
                      <div className={styles.muted}>{g.requestedByName}: {g.reason}</div>
                    </td>
                    <td>{scopeLabel(g.scope)}</td>
                    <td><StatusChip tone={TONE[g.state]}>{SUPPORT_STATE_LABEL[g.state]}</StatusChip></td>
                    <td>{g.state === "open" && g.endsAt ? timeLeft(g.endsAt, now) : g.state === "requested" ? `${g.hours} h once granted` : g.endedAt ? formatWhen(g.endedAt, now) : g.endsAt ? formatWhen(g.endsAt, now) : "—"}</td>
                    <td>
                      {g.state === "open" && (
                        <div className={styles.row}>
                          <Link className={styles.link} href={`/console/support/${g.id}`}>Open</Link>
                          <ActionForm action={changeSupportAction} submitLabel="End now" variant="danger">
                            <input type="hidden" name="grantId" value={g.id} />
                            <input type="hidden" name="kind" value="end" />
                          </ActionForm>
                        </div>
                      )}
                      {g.state === "requested" && (
                        <ActionForm action={changeSupportAction} submitLabel="Cancel" variant="secondary">
                          <input type="hidden" name="grantId" value={g.id} />
                          <input type="hidden" name="kind" value="cancel" />
                        </ActionForm>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        <section className={`${styles.card} ${styles.cardBody} ${styles.side}`} aria-labelledby="request-title">
          <h2 id="request-title" className={styles.cardTitle}>New request</h2>
          <ActionForm action={requestSupportAction} submitLabel="Send to Administrator" pendingLabel="Sending…">
            <Select label="School" name="schoolId" placeholder="Choose a school" options={schools.map((s) => ({ value: s.id, label: s.name }))} required />
            <Input label="Reason" name="reason" placeholder="e.g. Report cards show the wrong grade" required />
            <Select label="Scope" name="scope" options={SUPPORT_SCOPES.map((s) => ({ value: s.key, label: s.label }))} />
            <Select label="For" name="hours" defaultValue="2" options={SUPPORT_HOURS.map((h) => ({ value: String(h), label: `${h} ${h === 1 ? "hour" : "hours"}` }))} />
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
