// /practice/redeem — redeem a mock code (Figma Q06 2081:526, phone Q06.m 2081:579).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePracticeUser } from "@/features/practice/session";
import { LearnerShell } from "@/features/practice/ui/LearnerShell";
import { RedeemForm } from "@/features/practice/ui/RedeemForm";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Redeem a code · Edupilot Practice" };

export default async function RedeemPage() {
  const user = await requirePracticeUser();
  if (user.role === "editor") redirect("/practice/team/codes");
  return (
    <LearnerShell user={user} current="redeem">
      <div>
        <h1 className={styles.title}>Redeem a code</h1>
        <p className={styles.subtitle}>Enter the code from your school or a Practice pack.</p>
      </div>
      <RedeemForm />
    </LearnerShell>
  );
}
