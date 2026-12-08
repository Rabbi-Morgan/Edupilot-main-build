// /apply/<slug>/done — "Application received" with the reference to quote when calling.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicApplicationPage } from "@/features/admissions/public";
import own from "@/features/admissions/ui/admissions.module.css";
import { PublicLayout } from "@/features/admissions/ui/PublicLayout";
import styles from "@/features/pupils/ui/people.module.css";

export const metadata: Metadata = { title: "Application received" };

export default async function ApplyDonePage({ params, searchParams }: PageProps<"/apply/[slug]/done">) {
  const { slug } = await params;
  const page = await publicApplicationPage(slug);
  if (!page) notFound();
  const ref = (await searchParams).ref;
  const reference = typeof ref === "string" && /^APP-[\w-]{1,20}$/.test(ref) ? ref : "";

  return (
    <PublicLayout slug={slug} schoolName={page.school.name} theme={page.theme} hasLogo={page.hasLogo} logoVersion={page.logoVersion} subtitle={page.motto}>
      <section className={styles.card}>
        <h1 className={own.publicTitle}>Application received</h1>
        <p className={styles.cardText}>
          Thank you. {page.school.name} will contact you about the next step, such as an entrance test or interview.
        </p>
        {reference && (
          <p className={styles.cardText}>
            Your reference: <span className={styles.mono}>{reference}</span>. Please quote it if you call the school.
          </p>
        )}
      </section>
    </PublicLayout>
  );
}
