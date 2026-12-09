// Result link rules with no database: tokens, the link's state, the second check and the
// WhatsApp message (brief 15.3). Kept apart so tests can check them directly.
import { randomBytes } from "node:crypto";
import { sha256 } from "@/features/auth/crypto";

// Brief 15.3: "at least 32 random characters". 32 bytes → 43 URL-safe characters.
export function newLinkToken(): string {
  return randomBytes(32).toString("base64url");
}

export const hashLinkToken = sha256;

// Brief 15.3: "a lock after 5 wrong attempts".
export const MAX_DIGIT_ATTEMPTS = 5;
// Default "Expires on" in the create form (Figma A07.16 example: about four weeks).
export const DEFAULT_LINK_DAYS = 28;
// How long a browser that passed the second check may keep reading the card.
export const PASS_MINUTES = 30;
// The httpOnly cookie holding that pass, only sent to /r/… pages.
export const PASS_COOKIE = "edupilot_result_pass";

export type LinkState = "active" | "locked" | "expired" | "revoked";

export function linkState(link: { revokedAt: Date | null; lockedAt: Date | null; expiresOn: string }, today: string): LinkState {
  if (link.revokedAt) return "revoked";
  if (link.lockedAt) return "locked";
  if (link.expiresOn < today) return "expired";
  return "active";
}

export const LINK_STATE: Record<LinkState, { label: string; tone: "success" | "danger" | "neutral" | "warning" }> = {
  active: { label: "Active", tone: "success" },
  locked: { label: "Locked", tone: "danger" },
  revoked: { label: "Revoked", tone: "neutral" },
  expired: { label: "Expired", tone: "warning" },
};

// The second check: the last four digits of any guardian's phone in the pupil's family. The
// pupil's name or ID is never used (brief 15.3), since those are easy to guess.
export function lastFour(phone: string): string {
  return phone.replace(/\D/g, "").slice(-4);
}

export function digitsMatch(entered: string, phones: string[]): boolean {
  const digits = entered.replace(/\D/g, "");
  return digits.length === 4 && phones.some((p) => lastFour(p) === digits);
}

// "0803 555 0142" → "2348035550142" for wa.me (international, digits only).
export function whatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) return `234${digits.slice(1)}`;
  return digits;
}

// Click to chat (brief 15.3): the number comes from the guardian record, never typed by staff,
// and WhatsApp opens with the message ready. No API, no cost per message.
export function whatsAppLink(phone: string, message: string): string {
  return `https://wa.me/${whatsAppNumber(phone)}?text=${encodeURIComponent(message)}`;
}

export function shareMessage(input: { guardianName: string; pupilFirstName: string; termLabel: string; schoolName: string; url: string; expiresOn: string }): string {
  return [
    `Dear ${input.guardianName},`,
    `${input.pupilFirstName}'s ${input.termLabel} report card from ${input.schoolName} is ready.`,
    `Open it here: ${input.url}`,
    `You will be asked for the last four digits of your phone number. The link works until ${input.expiresOn}.`,
  ].join("\n");
}
