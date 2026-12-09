// /welcome — Figma A02.3 (2027:100): "Welcome back, <name>. Signed in as <group> · <school>".
import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icon/Icon";
import { requireActor } from "@/features/auth/current-user";
import { AuthLayout } from "@/features/auth/ui/AuthLayout";
import styles from "@/features/auth/ui/auth-forms.module.css";
import { greetingName } from "@/lib/names";

export const metadata: Metadata = { title: "Welcome · Edupilot" };

export default async function WelcomePage() {
  const actor = await requireActor();
  const firstName = greetingName(actor.fullName);
  const groups = actor.groups.map((g) => g.name).join(", ") || "no group yet";

  return (
    <AuthLayout>
      <div className={styles.welcome}>
        <span className={styles.tick}>
          <Icon name="check" size={28} />
        </span>
        <h1 className={styles.welcomeTitle}>Welcome back, {firstName}</h1>
        <p className={styles.lead}>
          Signed in as {groups} · {actor.schoolName}
        </p>
        {/* "/" is the home dashboard for staff (S13) and the parent portal for parents. */}
        <Link href="/" className={styles.buttonLink}>
          Open dashboard
        </Link>
      </div>
    </AuthLayout>
  );
}
