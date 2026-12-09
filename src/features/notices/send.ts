// Hands one message to its provider. Email: the platform's sender (Resend, or the dev inbox).
// SMS and WhatsApp: Termii, with the school's own key. Outside production SMS and WhatsApp are
// never sent for real: they land in the dev inbox (/dev/mail) like emails do.
// Throws when the provider refuses; the queue then retries (queue.ts).
import { getEnv } from "@/config/env";
import type { MessageChannel } from "@/db/schema";
import { devOutbox, sendEmail } from "@/features/email/send";
import type { Provider } from "./channels";

export type Outgoing = { channel: MessageChannel; recipient: string; subject: string; body: string; html: string | null };
export type Sender = (message: Outgoing, provider: Provider) => Promise<void>;

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function plainHtml(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

// "08035550142" → "2348035550142", the form Termii expects.
export function internationalPhone(digits: string): string {
  return /^0\d{10}$/.test(digits) ? `234${digits.slice(1)}` : digits;
}

export const realSender: Sender = async (message, provider) => {
  if (message.channel === "email") {
    await sendEmail({ to: message.recipient, subject: message.subject, text: message.body, html: message.html ?? plainHtml(message.body) });
    return;
  }
  const label = message.channel === "sms" ? "SMS" : "WhatsApp";
  if (!getEnv().IS_PRODUCTION) {
    const outbox = devOutbox();
    outbox.unshift({ to: message.recipient, subject: `[${label}] ${message.subject}`, text: message.body, html: plainHtml(message.body), sentAt: new Date() });
    outbox.splice(50);
    console.log(`\n[dev ${label}] to ${message.recipient}\n${message.body}\n`);
    return;
  }
  const response = await fetch("https://api.ng.termii.com/api/sms/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: provider.apiKey,
      to: internationalPhone(message.recipient),
      from: provider.senderId,
      sms: message.body,
      type: "plain",
      channel: message.channel === "whatsapp" ? "whatsapp" : "generic",
    }),
  });
  if (!response.ok) throw new Error(`Termii refused the ${label} (HTTP ${response.status}).`);
};
