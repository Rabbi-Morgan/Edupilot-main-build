// /r/<token> — the result link a parent opens without signing in (role matrix A09 "Result Link
// Viewer"; brief 15.3). States: unknown, revoked, locked, expired, the four-digit check, not
// ready, fee blocked, and the report card. Not drawn in Figma (docs/DESIGN-GAPS.md): built with
// the sign-in screens' calm single column and the A4 card. The page is never indexed and sends
// no referrer, so the token does not leak to other sites.
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { naira } from "@/features/fees/money";
import { BankDetails } from "@/features/portal/ui/BankDetails";
import { PrintButton } from "@/features/reports/ui/PrintButton";
import { ReportCard } from "@/features/reports/ui/ReportCard";
import cardStyles from "@/features/reports/ui/report-card.module.css";
import { MAX_DIGIT_ATTEMPTS, PASS_COOKIE } from "@/features/result-links/rules";
import { DigitsForm } from "@/features/result-links/ui/DigitsForm";
import styles from "@/features/result-links/ui/viewer.module.css";
import { resultLinkSchoolSlug, viewResultLink, type ViewSchool } from "@/features/result-links/viewer";
import { sendToSchoolAddress } from "@/features/school-address/server";

export const metadata: Metadata = { title: "Report card", referrer: "no-referrer", robots: { index: false, follow: false } };

const MESSAGES = {
  unknown: { title: "This link does not work", text: "Check that the whole link was copied, or ask the school for a new one." },
  revoked: { title: "This link has been withdrawn", text: "The school has stopped this link. Please ask the school for a new one." },
  locked: { title: "This link is locked", text: `The digits were entered wrongly ${MAX_DIGIT_ATTEMPTS} times. Please contact the school to unlock it.` },
  expired: { title: "This link has expired", text: "Please ask the school to send you a new link." },
  not_ready: { title: "The report card is not available", text: "Please contact the school." },
} as const;

function Box({ school, children }: { school?: ViewSchool; children: React.ReactNode }) {
  return (
    <div className={styles.page} data-theme={school?.theme ?? "indigo"}>
      <main className={styles.box}>
        {school && <p className={styles.school}>{school.name}</p>}
        {children}
      </main>
    </div>
  );
}

export default async function ResultLinkViewerPage({ params }: PageProps<"/r/[token]">) {
  const { token } = await params;
  // S26: the link opens at its school's own address.
  const slug = await resultLinkSchoolSlug(token);
  if (slug) await sendToSchoolAddress(slug, `/r/${token}`);
  const pass = (await cookies()).get(PASS_COOKIE)?.value;
  const view = await viewResultLink(token, pass);

  if (view.kind === "ask") {
    return (
      <Box school={view.school}>
        <h1 className={styles.title}>Report card</h1>
        <p className={styles.text}>
          To keep your child&apos;s report private, enter the last four digits of your phone number as the school has it. {view.attemptsLeft} attempt
          {view.attemptsLeft === 1 ? "" : "s"} left.
        </p>
        <DigitsForm token={token} />
      </Box>
    );
  }
  if (view.kind === "blocked") {
    return (
      <Box school={view.school}>
        <h1 className={styles.title}>School fees are unpaid</h1>
        <p className={styles.text}>
          The report card is available once {naira(view.amount)} of school fees is paid and the school has confirmed it. Pay by bank transfer, then send the bank reference to the school.
        </p>
        <BankDetails bank={view.bank} />
      </Box>
    );
  }
  if (view.kind === "card") {
    const card = view.data.cards[0];
    return (
      <div className={cardStyles.canvas} data-theme={view.data.school.theme}>
        <div className={cardStyles.toolbar}>
          <span className={cardStyles.toolbarTitle}>
            {card.pupil.name} · {view.data.term.label}
          </span>
          <PrintButton label="Print or save as PDF" />
        </div>
        <main className={cardStyles.sheet}>
          <ReportCard data={view.data} card={card} />
        </main>
      </div>
    );
  }
  const message = MESSAGES[view.kind];
  return (
    <Box school={view.kind === "unknown" ? undefined : view.school}>
      <h1 className={styles.title}>{message.title}</h1>
      <p className={styles.text}>{message.text}</p>
    </Box>
  );
}
