// /attendance/register — the class teacher's register for today (Figma A06.7 / A06.m7).
// Only the class teacher of the class (refused on the server for other classes). Morning and
// Afternoon are links, so each half is its own form.
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getRegister, isPart, myRegisterArms } from "@/features/attendance/register";
import { RegisterForm } from "@/features/attendance/ui/RegisterForm";
import own from "@/features/attendance/ui/attendance.module.css";
import { requirePermission } from "@/features/auth/current-user";
import styles from "@/features/pupils/ui/people.module.css";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Class register · Edupilot" };

export default async function RegisterPage({ searchParams }: PageProps<"/attendance/register">) {
  const actor = await requirePermission("attendance.take");
  const params = await searchParams;
  const arms = await myRegisterArms(actor);
  if (arms.length === 0) {
    return (
      <div className={styles.page}>
        <PageHeader title="Class register" />
        <section className={styles.card}>
          <p className={styles.cardText}>
            You are not the class teacher of any class. An Administrator sets class teachers in School setup → Teacher
            assignments.
          </p>
        </section>
      </div>
    );
  }
  const armId = arms.some((a) => a.id === params.arm) ? String(params.arm) : arms[0].id;
  const part = typeof params.part === "string" && isPart(params.part) ? params.part : "morning";
  let register;
  try {
    register = await getRegister(actor, armId, new Date());
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Class register" />
        <section className={styles.card}>
          <p className={styles.cardText}>{error.message}</p>
        </section>
      </div>
    );
  }
  const editable = register.status === "open";
  const link = (p: string, arm = armId) => `/attendance/register?arm=${arm}&part=${p}`;
  return (
    <div className={styles.page}>
      <PageHeader title="Class register" subtitle={`${register.arm.label} · ${formatDay(register.day)}`} />
      {arms.length > 1 && (
        <nav aria-label="Your classes" className={own.parts}>
          {arms.map((a) => (
            <Link key={a.id} href={link(part, a.id)} className={`${own.part} ${a.id === armId ? own.partActive : ""}`} aria-current={a.id === armId ? "page" : undefined}>
              {a.label}
            </Link>
          ))}
        </nav>
      )}
      <nav aria-label="Half of the day" className={own.parts}>
        {(["morning", "afternoon"] as const).map((p) => (
          <Link key={p} href={link(p)} className={`${own.part} ${p === part ? own.partActive : ""}`} aria-current={p === part ? "page" : undefined}>
            {p === "morning" ? "Morning" : "Afternoon"}
          </Link>
        ))}
      </nav>
      {params.saved === "confirmed" && <AlertBanner tone="success" title="Register confirmed" />}
      {params.saved === "draft" && <AlertBanner tone="success" title="Draft saved" />}
      {register.status === "open" ? (
        <AlertBanner title="Gate scans are ticked for you">
          Pupils scanned at the gate are already ticked. If the gate is not in use, tick each pupil who is present: a tick in
          the morning counts the whole day. Use Afternoon to untick a pupil who went home early (a half day counts 0.5).
          Registers not confirmed by {register.dayEndsAt} are confirmed automatically.
        </AlertBanner>
      ) : (
        <AlertBanner tone="info" title={register.status === "confirmed" ? "This register is confirmed" : "Confirmed automatically"}>
          {register.status === "confirmed"
            ? `Confirmed by ${register.confirmedBy ?? "a teacher"} at ${register.confirmedAt}.`
            : `The school day ended at ${register.dayEndsAt}.`}{" "}
          To change a mark, ask Administration to make a correction.
        </AlertBanner>
      )}
      <RegisterForm key={`${armId}-${part}`} armId={armId} part={part} rows={register.rows} editable={editable} />
    </div>
  );
}
