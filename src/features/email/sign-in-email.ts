// Wording of the sign-in email. Edit the text here.
import type { EmailMessage } from "./send";

type SignInEmailInput = {
  to: string;
  name: string;
  schoolName: string;
  link: string;
  code: string;
  minutesValid: number;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function signInEmail(input: SignInEmailInput): EmailMessage {
  const firstName = input.name.split(" ")[0] ?? input.name;
  const subject = `Your ${input.schoolName} sign-in link`;

  const text = [
    `Hello ${firstName},`,
    "",
    `Use this link to sign in to ${input.schoolName}:`,
    input.link,
    "",
    `Or type this code on the sign-in page: ${input.code}`,
    "",
    `The link and code work once and expire after ${input.minutesValid} minutes.`,
    "If you did not ask to sign in, you can ignore this email.",
  ].join("\n");

  const html = `
<p>Hello ${escapeHtml(firstName)},</p>
<p>Use this link to sign in to ${escapeHtml(input.schoolName)}:</p>
<p><a href="${escapeHtml(input.link)}">Sign in to ${escapeHtml(input.schoolName)}</a></p>
<p>Or type this code on the sign-in page:</p>
<p style="font-size:24px;font-weight:700;letter-spacing:4px">${input.code}</p>
<p>The link and code work once and expire after ${input.minutesValid} minutes.<br>
If you did not ask to sign in, you can ignore this email.</p>`;

  return { to: input.to, subject, text, html };
}
