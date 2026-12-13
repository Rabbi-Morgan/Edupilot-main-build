// /find-school — S26, the shared address (app.edu-pilot.net). Each school has its own address
// now; this page finds it by name. Old bookmarks land here too (the proxy adds ?next=): someone
// still signed in at the shared address is moved to their school's address at once.
// No Figma frame (DESIGN-GAPS #195): built with the sign-in pages' layout.
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { SESSION_COOKIE } from "@/features/auth/cookies";
import { handoverUrl, parkSession } from "@/features/auth/handover";
import { findSession } from "@/features/auth/sessions";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { clientIp } from "@/features/operations/client-ip";
import { hit, LIMITS } from "@/features/operations/rate-limit";
import { FIND_MIN_LETTERS, findSchools } from "@/features/school-address/find";
import { safeNext } from "@/features/school-address/rules";
import { hostSite, schoolAddressLabel, schoolOrigin } from "@/features/school-address/server";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";

export const metadata: Metadata = { title: "Find your school · Edupilot" };

export default async function FindSchoolPage({ searchParams }: PageProps<"/find-school">) {
  const { q: rawQ, next: rawNext } = await searchParams;
  const q = typeof rawQ === "string" ? rawQ.slice(0, 80) : "";
  const next = safeNext(typeof rawNext === "string" ? rawNext : "", "/");
  // With one address (no ROOT_DOMAIN) there is nothing to find.
  if ((await hostSite()).kind !== "app") redirect("/sign-in");

  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token && (await findSession(getDb(), token))) {
    const parked = await parkSession(getDb(), token);
    if (parked) redirect(handoverUrl(parked, next));
  }

  const searched = q.trim().length >= FIND_MIN_LETTERS;
  const allowed = searched ? await hit(LIMITS.findSchoolPerIp, await clientIp()) : true;
  const found = searched && allowed ? await findSchools(q) : [];

  return (
    <AuthLayout>
      <div className={styles.heading}>
        <h1 className={styles.title}>Find your school</h1>
        <p className={styles.lead}>Each school has its own Edupilot address. Type your school&apos;s name to go there.</p>
      </div>
      <form method="get" className={styles.form}>
        {next !== "/" && <input type="hidden" name="next" value={next} />}
        <Input label="School name" name="q" defaultValue={q} autoComplete="organization" required minLength={FIND_MIN_LETTERS} className={styles.full} />
        <Button type="submit" className={styles.full}>
          Find
        </Button>
      </form>
      {searched && !allowed && <p className={styles.problem}>Too many searches. Please wait a few minutes.</p>}
      {searched && allowed && found.length === 0 && <p className={styles.lead}>No school matches &ldquo;{q}&rdquo;. Check the spelling, or ask your school for its address.</p>}
      {found.length > 0 && (
        <ul className={styles.links}>
          {found.map((school) => (
            <li key={school.slug}>
              <a href={`${schoolOrigin(school.slug)}${next === "/" ? "/sign-in" : next}`}>
                {school.name} · {schoolAddressLabel(school.slug)}
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.links}>
        Don&apos;t know your school&apos;s address? <Link href={next === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(next)}`}>Sign in here</Link> and we will take you there.
      </p>
    </AuthLayout>
  );
}
