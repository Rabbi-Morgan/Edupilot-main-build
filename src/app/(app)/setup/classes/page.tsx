// /setup/classes — Figma A03.3 Classes and subjects (desktop 2039:481, mobile 2049:883).
// Classes with their arms (Primary 5 → 5A, 5B), and subjects per level. The Pupils and
// Class teacher columns arrive with pupils and teachers in S3 (docs/DESIGN-GAPS.md).
import type { Metadata } from "next";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requirePermission } from "@/features/auth/current-user";
import { listClasses, listSubjects, type ClassRow } from "@/features/setup/classes";
import { lastChange } from "@/features/setup/last-change";
import { levelLabel } from "@/features/setup/levels";
import { ClassForm } from "@/features/setup/ui/ClassForm";
import { LastChange } from "@/features/setup/ui/LastChange";
import { SetupHeader } from "@/features/setup/ui/SetupHeader";
import { Subjects } from "@/features/setup/ui/Subjects";
import styles from "@/features/setup/ui/setup.module.css";

export const metadata: Metadata = { title: "Classes and subjects · Edupilot" };

// "Primary 5" + arm "A" → "5A" when the name ends in a number, as staff say it;
// otherwise "Reception · A".
function armLabel(cls: ClassRow, arm: string) {
  const number = cls.name.match(/(\d+)$/)?.[1];
  return number && arm.length <= 2 ? `${number}${arm}` : `${cls.name} · ${arm}`;
}

function Arms({ cls }: { cls: ClassRow }) {
  return (
    <span className={styles.chips}>
      {cls.arms.map((arm) => (
        <StatusChip key={arm.id} tone="brand">
          {armLabel(cls, arm.name)}
        </StatusChip>
      ))}
    </span>
  );
}

export default async function ClassesPage() {
  const actor = await requirePermission("school.manage");
  const [classes, subjects, change] = await Promise.all([
    listClasses(actor),
    listSubjects(actor),
    lastChange(actor, ["class", "subject"]),
  ]);

  return (
    <div className={styles.page}>
      <SetupHeader current="classes" action={<ClassForm />} />

      <section className={styles.card} aria-labelledby="classes-title">
        <h2 id="classes-title" className={styles.cardTitle}>
          Classes
        </h2>
        <div className={styles.desktopOnly}>
          <Table
            caption="Classes"
            columns={[
              { key: "name", header: "Class" },
              { key: "level", header: "Level" },
              { key: "arms", header: "Arms" },
              { key: "id", header: "", align: "right" },
            ]}
            rows={classes}
            rowKey={(c) => c.id}
            render={{
              level: (c) => levelLabel(c.level),
              arms: (c) => <Arms cls={c} />,
              id: (c) => <ClassForm existing={c} />,
            }}
            empty="No classes yet. Add the first one with “Add class”."
          />
        </div>

        {/* Phones: one card per class (A03.m3). */}
        <ul className={`${styles.mobileOnly} ${styles.cardList}`}>
          {classes.length === 0 && <li className={styles.cardText}>No classes yet.</li>}
          {classes.map((c) => (
            <li key={c.id} className={styles.itemCard}>
              <div className={styles.itemCardTop}>
                <div>
                  <p className={styles.itemName}>{c.name}</p>
                  <p className={styles.muted}>
                    {levelLabel(c.level)} · Arms {c.arms.map((a) => a.name).join(", ")}
                  </p>
                </div>
                <ClassForm existing={c} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Subjects subjects={subjects} />

      <LastChange change={change} />
    </div>
  );
}
