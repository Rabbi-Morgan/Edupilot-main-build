"use client";
// Redeem a code (Figma Q06 2081:526; the error state Q06.m 2081:579).
import { useActionState } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Icon } from "@/components/Icon/Icon";
import { Input } from "@/components/Input/Input";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { formatDay } from "@/lib/format";
import { redeemAction, type RedeemState } from "../mock-actions";
import styles from "./practice.module.css";

export function RedeemForm() {
  const [state, run, pending] = useActionState<RedeemState, FormData>(redeemAction, {});
  const r = state.redeemed;
  return (
    <div className={styles.resultGrid}>
      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Enter your code</h2>
        <form action={run} className={styles.formatGroup}>
          <Input label="Code" name="code" placeholder="EDU-7K2M-9QX4" helper="Codes have 8 letters and numbers after EDU." autoComplete="off" autoCapitalize="characters" required />
          {state.error && (
            <AlertBanner tone="danger" title="That code did not work">{state.error}</AlertBanner>
          )}
          <Button type="submit" disabled={pending}>{pending ? "Checking…" : state.error ? "Try again" : "Redeem code"}</Button>
        </form>
      </section>
      <section className={styles.card} aria-live="polite">
        <h2 className={styles.cardTitle}>After you redeem</h2>
        {r ? (
          <>
            <div><StatusChip tone="success">Code accepted</StatusChip></div>
            {r.schoolName && <p className={styles.strong}>From {r.schoolName}</p>}
            <p className={styles.muted}>This unlocks {r.examName} mock exams until {formatDay(r.validUntil)}.</p>
            <div><ButtonLink href="/practice/mocks">Go to mock exams</ButtonLink></div>
          </>
        ) : (
          <p className={styles.muted}>A code unlocks the mock exams of one exam, e.g. BECE, until the date on the code&apos;s batch. Each code works once.</p>
        )}
        <div className={styles.explain}>
          <p className={styles.explainTitle}><Icon name="shield" size={16} /> Your results stay yours</p>
          <p>Pupils are never ranked. If you came from your school, your parents and teachers see your mock scores.</p>
        </div>
      </section>
    </div>
  );
}
