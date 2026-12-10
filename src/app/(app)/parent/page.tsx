// /parent — the parent's home (Figma A09 Home · Mobile 375 2031:2, 2031:92; A09.d1 2052:232).
// Child switcher, a card per child (attendance this term, today's arrival, fee balance), the fee
// banner, the latest released report card, notices from school and what is coming up.
// The Practice card (A09 mobile) is not built; S15 adds a "Practice" link on each child card instead (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Avatar } from "@/components/Avatar/Avatar";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { requireActor } from "@/features/auth/current-user";
import { comingUp } from "@/features/calendar/events";
import { shortDay } from "@/features/calendar/month";
import { naira } from "@/features/fees/money";
import { mayUsePortal, photoUrlFor, type Child } from "@/features/portal/children";
import { getParentHome } from "@/features/portal/pages";
import { practiceOpenFor } from "@/features/practice/school-link";
import type { ChildSummary } from "@/features/portal/summary";
import { ChildPills } from "@/features/portal/ui/ChildPills";
import { PracticeButton } from "@/features/practice/ui/PracticeButton";
import { NoChildren } from "@/features/portal/ui/NoChildren";
import styles from "@/features/portal/ui/portal.module.css";
import { formatDay } from "@/lib/format";
import { greetingName } from "@/lib/names";

export const metadata: Metadata = { title: "Home · Edupilot" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

export default async function ParentHomePage({ searchParams }: PageProps<"/parent">) {
  const actor = await requireActor();
  if (!mayUsePortal(actor)) redirect("/no-access");
  const childId = one((await searchParams).child);
  const home = await getParentHome(actor, childId);
  // S15: a Practice button per child once the practice team has connected the school.
  const practiceOpen = await practiceOpenFor(actor.schoolId);
  if (childId && !home.child) notFound();
  const events = await comingUp(actor, home.today);

  return (
    <div className={styles.page}>
      <div>
        <h1 className={styles.greeting}>Hello, {greetingName(actor.fullName)}</h1>
        <p className={styles.lead}>
          {home.children.length > 0 ? `Your children at ${actor.schoolName}` : actor.schoolName}
          {home.term ? ` · ${home.term.label}` : ""}
        </p>
      </div>
      {home.children.length === 0 ? (
        <NoChildren />
      ) : (
        <>
          <ChildPills items={home.children} current={home.child} path="/parent" />
          <div className={styles.cards}>
            {home.children.map((c) => (
              <ChildCard key={c.id} child={c} summary={home.summaries.get(c.id)!} hiddenOnPhone={c.id !== home.child?.id} practiceOpen={practiceOpen} />
            ))}
          </div>
          {home.child && <ChildBanners child={home.child} summary={home.summaries.get(home.child.id)!} />}
        </>
      )}
      <div className={styles.split}>
        <section className={styles.card} aria-labelledby="notices-title">
          <h2 id="notices-title" className={styles.cardTitle}>
            Notices from school
          </h2>
          {home.notices.length === 0 ? (
            <p className={styles.empty}>No notices yet.</p>
          ) : (
            home.notices.map((n) => (
              <div key={n.id} className={styles.notice}>
                <p className={styles.rowTitle}>{n.title}</p>
                <p className={styles.rowMeta}>{formatDay(n.sentOn.toISOString().slice(0, 10))}</p>
              </div>
            ))
          )}
          <Link href="/parent/notices" className={styles.textLink}>
            All notices
          </Link>
        </section>
        <section className={styles.card} aria-labelledby="coming-title">
          <h2 id="coming-title" className={styles.cardTitle}>
            Coming up
          </h2>
          {events.length === 0 ? (
            <p className={styles.empty}>Nothing in the next few weeks.</p>
          ) : (
            <ul className={styles.list}>
              {events.map((e) => (
                <li key={e.id} className={styles.links}>
                  <StatusChip tone="brand">{shortDay(e.startsOn)}</StatusChip>
                  <span className={styles.meta}>{e.title}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/calendar" className={styles.textLink}>
            School calendar
          </Link>
        </section>
      </div>
    </div>
  );
}

function ChildCard({ child, summary, hiddenOnPhone, practiceOpen }: { child: Child; summary: ChildSummary; hiddenOnPhone: boolean; practiceOpen: boolean }) {
  const q = `?child=${child.id}`;
  return (
    <article className={`${styles.card} ${hiddenOnPhone ? styles.otherChild : ""}`}>
      <div className={styles.cardHead}>
        <Avatar name={child.name} size={52} photoUrl={child.photoVersion ? photoUrlFor(child.id, child.photoVersion) : undefined} />
        <div>
          <h2 className={styles.name}>{child.name}</h2>
          <p className={styles.meta}>
            {child.className} · <span className={styles.mono}>{child.admissionNumber}</span>
          </p>
        </div>
      </div>
      <div className={styles.links}>
        {summary.today ? <StatusChip tone="success">{summary.today}</StatusChip> : <StatusChip>Not marked in today</StatusChip>}
        {summary.balance > 0 && <StatusChip tone="warning">{`${naira(summary.balance)} due`}</StatusChip>}
      </div>
      <div className={styles.tiles}>
        <div className={styles.tile}>
          <p className={styles.tileValue}>{summary.attendancePercent === null ? "—" : `${summary.attendancePercent}%`}</p>
          <p className={styles.tileLabel}>Attendance this term</p>
        </div>
        <div className={styles.tile}>
          <p className={styles.tileValue}>{summary.daysAbsent}</p>
          <p className={styles.tileLabel}>Days absent</p>
        </div>
        <div className={styles.tile}>
          <p className={styles.tileValue}>{naira(summary.balance)}</p>
          <p className={styles.tileLabel}>Fee balance</p>
        </div>
      </div>
      <div className={styles.links}>
        <Link href={`/parent/results${q}`} className={styles.textLink}>
          View results
        </Link>
        <Link href={`/parent/fees${q}`} className={styles.textLink}>
          View fees
        </Link>
        <Link href={`/parent/attendance${q}`} className={styles.textLink}>
          Attendance
        </Link>
        {practiceOpen && <PracticeButton childId={child.id} className={styles.textLink} />}
      </div>
    </article>
  );
}

function ChildBanners({ child, summary }: { child: Child; summary: ChildSummary }) {
  const q = `?child=${child.id}`;
  return (
    <>
      {summary.blockedAmount !== null ? (
        <AlertBanner tone="danger" title={`${child.firstName}'s results are hidden until school fees are paid`}>
          {naira(summary.blockedAmount)} of school fees is unpaid. <Link href={`/parent/fees${q}`}>See how to pay</Link>.
        </AlertBanner>
      ) : (
        summary.balance > 0 && (
          <AlertBanner tone="warning" title={`Balance due: ${naira(summary.balance)}`}>
            Pay by bank transfer, then enter the bank reference on the <Link href={`/parent/fees${q}`}>Fees page</Link>. The school confirms it and sends your receipt.
          </AlertBanner>
        )
      )}
      <section className={styles.card} aria-label="Latest report card">
        {summary.latestReport ? (
          <>
            <p className={styles.cardTitle}>{summary.latestReport.termLabel} report card</p>
            <p className={styles.meta}>{summary.latestReport.sessionName} · approved by the school</p>
            <div className={styles.links}>
              {summary.blockedAmount !== null ? (
                <StatusChip tone="danger">Hidden until fees are paid</StatusChip>
              ) : (
                <>
                  <StatusChip tone="success">Released</StatusChip>
                  <Link href={`/parent/results${q}`} className={styles.textLink}>
                    Open
                  </Link>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <p className={styles.cardTitle}>Report card</p>
            <p className={styles.meta}>{child.firstName}&apos;s report card shows here once the school releases it.</p>
          </>
        )}
      </section>
    </>
  );
}
