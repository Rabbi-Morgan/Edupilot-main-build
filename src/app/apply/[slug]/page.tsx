// /apply/<school slug> — the public online application form (plan S4). Anyone can open it;
// it only accepts applications while the school has switched it on (School setup → Online
// applications). Branded with the school's name, logo and colour.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicApplicationPage } from "@/features/admissions/public";
import own from "@/features/admissions/ui/admissions.module.css";
import { PublicApplicationForm } from "@/features/admissions/ui/PublicApplicationForm";
import { PublicLayout } from "@/features/admissions/ui/PublicLayout";
import styles from "@/features/pupils/ui/people.module.css";
import { LEVELS } from "@/features/setup/levels";

export async function generateMetadata({ params }: PageProps<"/apply/[slug]">): Promise<Metadata> {
  const page = await publicApplicationPage((await params).slug);
  return { title: page ? `Apply to ${page.school.name}` : "Apply · Edupilot" };
}

export default async function ApplyPage({ params }: PageProps<"/apply/[slug]">) {
  const { slug } = await params;
  const page = await publicApplicationPage(slug);
  if (!page) notFound();
  const order = (level: string) => LEVELS.findIndex((l) => l.key === level);
  const classes = [...page.classes].sort(
    (a, b) => order(a.level) - order(b.level) || a.name.localeCompare(b.name, "en", { numeric: true }),
  );

  return (
    <PublicLayout slug={slug} schoolName={page.school.name} theme={page.theme} hasLogo={page.hasLogo} logoVersion={page.logoVersion} subtitle={page.motto}>
      <div className={styles.stack} style={{ gap: 8 }}>
        <h1 className={own.publicTitle}>Apply for a place</h1>
        <p className={styles.cardText}>{page.intro || "Fill in the form and the school will contact you about the next step."}</p>
      </div>
      {page.open && classes.length > 0 ? (
        <PublicApplicationForm slug={slug} classes={classes} />
      ) : (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Not taking online applications</h2>
          <p className={styles.cardText}>
            {page.school.name} is not taking applications online at the moment.
            {page.phone || page.email ? ` Please contact the school${page.phone ? ` on ${page.phone}` : ""}${page.email ? `${page.phone ? " or" : ""} at ${page.email}` : ""}.` : ""}
          </p>
        </section>
      )}
    </PublicLayout>
  );
}
