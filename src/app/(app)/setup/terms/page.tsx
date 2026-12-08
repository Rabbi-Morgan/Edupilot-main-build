// /setup/terms — Figma A03.2 Terms and sessions (desktop 2039:266, mobile 2049:797).
// Each session that is not finished gets a card with its three terms; finished sessions
// are listed under "Previous sessions". Pupil counts arrive with pupils in S3.
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { lastChange } from "@/features/setup/last-change";
import { listSessions, type SessionRow, type TermRow } from "@/features/setup/terms";
import { LastChange } from "@/features/setup/ui/LastChange";
import { NewSession } from "@/features/setup/ui/NewSession";
import { SetupHeader } from "@/features/setup/ui/SetupHeader";
import { TermActions } from "@/features/setup/ui/TermActions";
import styles from "@/features/setup/ui/setup.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Terms and sessions · Edupilot" };

const TERM_CHIP: Record<TermRow["status"], { tone: ChipTone; label: string }> = {
  open: { tone: "success", label: "Open" },
  upcoming: { tone: "neutral", label: "Upcoming" },
  closed: { tone: "neutral", label: "Closed" },
};

const SESSION_CHIP: Record<SessionRow["status"], { tone: ChipTone; label: string }> = {
  active: { tone: "brand", label: "Active" },
  upcoming: { tone: "neutral", label: "Upcoming" },
  closed: { tone: "neutral", label: "Closed and locked" },
};

function SessionCard({ session }: { session: SessionRow }) {
  const chip = SESSION_CHIP[session.status];
  const starts = session.terms[0]?.opensOn;
  return (
    <section className={styles.card} aria-labelledby={`session-${session.id}`}>
      <div className={styles.sessionHead}>
        <div>
          <h2 id={`session-${session.id}`} className={styles.cardTitle}>
            {session.name} session
          </h2>
          <p className={styles.muted}>
            {session.status === "upcoming" ? "Starts" : "Started"} {formatDay(starts)} · {session.terms.length} terms
          </p>
        </div>
        <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
      </div>

      <div className={styles.desktopOnly}>
        <Table
          caption={`${session.name} terms`}
          columns={[
            { key: "name", header: "Term" },
            { key: "opensOn", header: "Opens" },
            { key: "closesOn", header: "Closes" },
            { key: "weeks", header: "Weeks" },
            { key: "status", header: "Status" },
            { key: "id", header: "", align: "right" },
          ]}
          rows={session.terms}
          rowKey={(t) => t.id}
          render={{
            opensOn: (t) => formatDay(t.opensOn),
            closesOn: (t) => formatDay(t.closesOn),
            status: (t) => <StatusChip tone={TERM_CHIP[t.status].tone}>{TERM_CHIP[t.status].label}</StatusChip>,
            id: (t) => <TermActions term={t} sessionName={session.name} />,
          }}
        />
      </div>

      {/* Phones: one card per term (A03.m2). */}
      <ul className={`${styles.mobileOnly} ${styles.cardList}`}>
        {session.terms.map((t) => (
          <li key={t.id} className={styles.itemCard}>
            <div className={styles.itemCardTop}>
              <div>
                <p className={styles.itemName}>{t.name}</p>
                <p className={styles.muted}>
                  {formatDay(t.opensOn)} – {formatDay(t.closesOn)} · {t.weeks} weeks
                </p>
              </div>
              <StatusChip tone={TERM_CHIP[t.status].tone}>{TERM_CHIP[t.status].label}</StatusChip>
            </div>
            <TermActions term={t} sessionName={session.name} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function TermsPage() {
  const actor = await requirePermission("school.manage");
  const [sessions, change] = await Promise.all([
    listSessions(actor),
    lastChange(actor, ["session", "term"]),
  ]);
  // Active first, then upcoming ones (soonest first); finished ones go in the table.
  const current = sessions
    .filter((s) => s.status !== "closed")
    .sort((a, b) => (a.status === "active" ? -1 : b.status === "active" ? 1 : a.terms[0].opensOn.localeCompare(b.terms[0].opensOn)));
  const previous = sessions.filter((s) => s.status === "closed");

  return (
    <div className={styles.page}>
      <SetupHeader current="terms" action={<NewSession />} />

      <AlertBanner title="Closing a term locks score entry">
        Teachers can no longer enter or change scores for a closed term. Only one term is open at a time.
      </AlertBanner>

      {current.length === 0 && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>No session yet</h2>
          <p className={styles.cardText}>
            Create the current session with &ldquo;New session&rdquo;, then open its first term.
          </p>
        </section>
      )}
      {current.map((session) => (
        <SessionCard key={session.id} session={session} />
      ))}

      {previous.length > 0 && (
        <section className={styles.card} aria-labelledby="previous-title">
          <h2 id="previous-title" className={styles.cardTitle}>
            Previous sessions
          </h2>
          <Table
            caption="Previous sessions"
            columns={[
              { key: "name", header: "Session" },
              { key: "terms", header: "Terms" },
              { key: "status", header: "Status" },
            ]}
            rows={previous}
            rowKey={(s) => s.id}
            render={{
              terms: (s) => `${formatDay(s.terms[0]?.opensOn)} – ${formatDay(s.terms.at(-1)?.closesOn)}`,
              status: () => <StatusChip tone="neutral">Closed and locked</StatusChip>,
            }}
          />
        </section>
      )}

      <LastChange change={change} />
    </div>
  );
}
