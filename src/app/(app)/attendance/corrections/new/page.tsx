// /attendance/corrections/new — New correction (Figma A06.11 / A06.m11). Three steps on one
// page: find the pupil (by name or School ID), pick the day, then the new mark and a reason.
// The absentee list links here with the pupil and day already chosen.
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/Button/Button";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { correctionTarget, findPupilsForCorrection } from "@/features/attendance/corrections";
import { CorrectionForm } from "@/features/attendance/ui/CorrectionForm";
import own from "@/features/attendance/ui/attendance.module.css";
import { Input } from "@/components/Input/Input";
import { requirePermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "New correction · Edupilot" };

export default async function NewCorrectionPage({ searchParams }: PageProps<"/attendance/corrections/new">) {
  const actor = await requirePermission("attendance.correct");
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? String(params[key]) : "");
  const target = text("pupil") ? await correctionTarget(actor, text("pupil"), text("day")) : null;

  if (!target) {
    const query = text("q");
    const found = query ? await findPupilsForCorrection(actor, query) : [];
    return (
      <div className={styles.page}>
        <PageHeader title="New correction" subtitle="Find the pupil whose mark you want to change." />
        <form method="get" className={`${styles.card} ${own.dayPicker}`}>
          <Input label="Pupil" name="q" defaultValue={query} helper="Search by name or School ID" autoFocus />
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        {query && (
          <ul className={own.pickList} aria-label="Pupils found">
            {found.length === 0 && <li className={styles.muted}>No pupil matches “{query}”.</li>}
            {found.map((p) => (
              <li key={p.id}>
                <Link className={own.pick} href={`/attendance/corrections/new?pupil=${p.id}`}>
                  <span>{p.name}</span>
                  <span className={styles.muted}>
                    {p.className} · <span className={own.mono}>{p.admissionNumber}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader title="New correction" subtitle="The reason is required before you can save." />
      <section className={styles.card}>
        <p className={styles.cardTitle}>
          {target.pupil.name} · {target.pupil.className}
        </p>
        <form method="get" className={own.dayPicker}>
          <input type="hidden" name="pupil" value={target.pupil.id} />
          <Input label="Date" type="date" name="day" defaultValue={target.day} max={target.today} helper="Any school day up to today" />
          <Button type="submit" variant="secondary">
            Show mark
          </Button>
        </form>
        <Link href="/attendance/corrections/new">Choose another pupil</Link>
      </section>
      <h2 className={own.sectionTitle}>Mark on {formatDay(target.day)}</h2>
      <CorrectionForm key={target.day} pupilId={target.pupil.id} day={target.day} current={target.current} />
    </div>
  );
}
