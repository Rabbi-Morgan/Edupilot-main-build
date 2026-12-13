// Wording of the invitation and password-reset emails. Edit the text here.
import type { EmailMessage } from "./send";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

type LinkEmailInput = { to: string; name: string; schoolName: string; username: string; link: string };

export function invitationEmail(input: LinkEmailInput & { days: number }): EmailMessage {
  const firstName = input.name.split(" ")[0] ?? input.name;
  const subject = `Your ${input.schoolName} Edupilot account`;
  const text = [
    `Hello ${firstName},`,
    "",
    `${input.schoolName} has made an Edupilot account for you. Your username is: ${input.username}`,
    "",
    "Open this link to choose your password:",
    input.link,
    "",
    `The link works once and expires after ${input.days} days. After that, sign in with your username,`,
    "email or (parents) your child's School ID, and your password.",
    "If you were not expecting this email, you can ignore it.",
  ].join("\n");
  const html = `
<p>Hello ${escapeHtml(firstName)},</p>
<p>${escapeHtml(input.schoolName)} has made an Edupilot account for you. Your username is: <strong>${escapeHtml(input.username)}</strong></p>
<p><a href="${escapeHtml(input.link)}">Choose your password</a></p>
<p>The link works once and expires after ${input.days} days. After that, sign in with your username,
email or (parents) your child's School ID, and your password.<br>
If you were not expecting this email, you can ignore it.</p>`;
  return { to: input.to, subject, text, html };
}

export function resetEmail(input: LinkEmailInput & { minutes: number }): EmailMessage {
  const firstName = input.name.split(" ")[0] ?? input.name;
  const subject = `Reset your ${input.schoolName} password`;
  const text = [
    `Hello ${firstName},`,
    "",
    `Someone asked to reset the password for your ${input.schoolName} account (username: ${input.username}).`,
    "Open this link to choose a new password:",
    input.link,
    "",
    `The link works once and expires after ${input.minutes} minutes.`,
    "If you did not ask for this, ignore this email: your password stays the same.",
  ].join("\n");
  const html = `
<p>Hello ${escapeHtml(firstName)},</p>
<p>Someone asked to reset the password for your ${escapeHtml(input.schoolName)} account (username: <strong>${escapeHtml(input.username)}</strong>).</p>
<p><a href="${escapeHtml(input.link)}">Choose a new password</a></p>
<p>The link works once and expires after ${input.minutes} minutes.<br>
If you did not ask for this, ignore this email: your password stays the same.</p>`;
  return { to: input.to, subject, text, html };
}
