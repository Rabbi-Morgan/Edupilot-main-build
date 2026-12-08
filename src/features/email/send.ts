// Sends an email. Without RESEND_API_KEY (development), the email is not sent: it is
// printed in the terminal and kept in memory for the /dev/mail page.
// With RESEND_API_KEY it goes through Resend's HTTP API (plain fetch, no SDK).
import { getEnv } from "@/config/env";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type SentEmail = EmailMessage & { sentAt: Date };

// Lives on globalThis so it survives Next.js dev reloads. Newest first, last 50 only.
const store = globalThis as unknown as { edupilotDevOutbox?: SentEmail[] };

export function devOutbox(): SentEmail[] {
  store.edupilotDevOutbox ??= [];
  return store.edupilotDevOutbox;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  const env = getEnv();

  if (!env.RESEND_API_KEY) {
    const outbox = devOutbox();
    outbox.unshift({ ...message, sentAt: new Date() });
    outbox.splice(50);
    console.log(`\n[dev email] to ${message.to}: ${message.subject}\n${message.text}\n`);
    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  });
  if (!response.ok) {
    throw new Error(`Email provider refused the message (HTTP ${response.status}).`);
  }
}
