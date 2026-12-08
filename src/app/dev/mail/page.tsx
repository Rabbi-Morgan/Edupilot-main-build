// /dev/mail — the development inbox. While RESEND_API_KEY is not set, emails are not sent;
// they are kept here (and printed in the terminal) so sign-in can be tested locally.
// Development only: returns 404 in production. Restarting the dev server empties it.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { devOutbox } from "@/features/email/send";
import styles from "@/features/users/ui/access.module.css";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Dev inbox · Edupilot" };

// Always read the current outbox, never a cached copy.
export const dynamic = "force-dynamic";

// Turns the links in a plain-text email into clickable links.
function withLinks(text: string) {
  return text.split(/(https?:\/\/\S+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} className={styles.textLink}>
        {part}
      </a>
    ) : (
      part
    ),
  );
}

export default function DevMailPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const emails = devOutbox();

  return (
    <main className={styles.page} style={{ padding: 32, margin: "0 auto" }}>
      <header>
        <h1 className={styles.title}>Dev inbox</h1>
        <p className={styles.subtitle}>
          Emails the app would have sent, newest first. Set RESEND_API_KEY to send real email.
        </p>
      </header>
      {emails.length === 0 && <p className={styles.cardText}>No emails yet.</p>}
      {emails.map((email, i) => (
        <article key={`${email.sentAt.getTime()}-${i}`} className={styles.card}>
          <div>
            <h2 className={styles.cardTitle}>{email.subject}</h2>
            <p className={styles.personEmail}>
              To {email.to} · {formatDateTime(email.sentAt)}
            </p>
          </div>
          <p className={styles.cardText} style={{ whiteSpace: "pre-wrap" }}>
            {withLinks(email.text)}
          </p>
        </article>
      ))}
    </main>
  );
}
