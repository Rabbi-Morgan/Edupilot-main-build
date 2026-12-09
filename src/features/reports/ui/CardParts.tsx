// Pieces every report card shares: header with the school's branding, the preview strip, the
// pupil photo, grade chips, comments, the grade key and the signature footer.
import type { ReactNode } from "react";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import type { SchemeBand } from "@/db/schema";
import { gradeTone } from "@/features/results/ui/grade-tone";
import type { CardSchool, ClassCards } from "../cards";
import styles from "./report-card.module.css";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function CardHeader({ school, title, term }: { school: CardSchool; title: string; term: string }) {
  const line = [school.address, school.email, school.motto ? `Motto: ${school.motto}` : ""].filter(Boolean).join(" · ");
  return (
    <header className={styles.header}>
      {school.hasLogo ? (
        // eslint-disable-next-line @next/next/no-img-element -- our own logo route; printed at its final size
        <img className={styles.logo} src={`/school/logo?v=${school.logoVersion}`} alt="" />
      ) : (
        <span className={`${styles.logo} ${styles.logoText}`} aria-hidden="true">
          {school.shortName || initials(school.name)}
        </span>
      )}
      <div className={styles.schoolBlock}>
        <h1 className={styles.schoolName}>{school.name}</h1>
        {line && <p className={styles.schoolLine}>{line}</p>}
      </div>
      <div className={styles.titleBlock}>
        <p className={styles.reportTitle}>{title}</p>
        <p className={styles.termTitle}>{term}</p>
      </div>
    </header>
  );
}

export function PreviewStrip({ data }: { data: ClassCards }) {
  if (data.approval) return null;
  return <p className={styles.preview}>Preview · these results are not approved yet. Do not send this card to parents.</p>;
}

export function PupilPhoto({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  if (photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- our own photo route; printed at its final size
    return <img className={styles.photo} src={photoUrl} alt={name} />;
  }
  return (
    <span className={`${styles.photo} ${styles.initials}`} role="img" aria-label={name}>
      {initials(name)}
    </span>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{children}</span>
    </div>
  );
}

export function GradeChip({ grade, total, bands, passMark }: { grade: string; total: number | null; bands: SchemeBand[]; passMark: number }) {
  if (!grade) return <span className={styles.missing}>–</span>;
  return <StatusChip tone={gradeTone(grade, total, bands, passMark)}>{grade}</StatusChip>;
}

// "–" for a mark not entered (a pupil who joined late), never 0.
export function Mark({ value, bold }: { value: number | null; bold?: boolean }) {
  if (value === null) return <span className={styles.missing}>–</span>;
  return <span className={`${styles.num} ${bold ? styles.total : ""}`}>{value}</span>;
}

export function CommentBox({ title, text }: { title: string; text: string }) {
  return (
    <section className={styles.comment}>
      <span className={styles.label}>{title}</span>
      <p className={styles.commentText}>{text || "–"}</p>
    </section>
  );
}

// "A 70 to 100 · B 60 to 69 · … · F below 40" from the term's bands.
export function gradeKeyText(bands: SchemeBand[]): string {
  return bands.map((b) => (b.min === 0 ? `${b.grade} below ${b.max + 1}` : `${b.grade} ${b.min} to ${b.max}`)).join(" · ");
}

export function SignatureFooter({ data }: { data: ClassCards }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.signature}>
        <div className={styles.signName}>{data.classTeacher}</div>
        <p className={styles.signRole}>Class teacher</p>
      </div>
      <div className={styles.signature}>
        <div className={styles.signName}>{data.headName}</div>
        <p className={styles.signRole}>Head of School</p>
      </div>
      {data.approval && (
        <p className={styles.approved}>
          ✓ Approved by {data.approval.by} · {data.approval.on}
        </p>
      )}
    </footer>
  );
}
