// S21 ID card rules with no database: the three designs, the gate QR text, a card's status,
// "Valid to", and matching photo file names to School IDs. Figma A05.6.
import { randomBytes } from "node:crypto";
import type { Actor } from "@/features/permissions/actor";

// The menu and pages ask this; the service functions check it again on the server.
export function mayUseIdCards(actor: Pick<Actor, "school" | "permissions">): boolean {
  return actor.school.features.idCards && actor.permissions.has("pupils.edit");
}

export type CardDesign = "classic" | "bold" | "landscape";

// Figma A05.6 "School design", in its order and words.
export const CARD_DESIGNS: { key: CardDesign; label: string; hint: string; landscape: boolean }[] = [
  { key: "classic", label: "Option A: Classic", hint: "Portrait · QR on the back", landscape: false },
  { key: "bold", label: "Option B: Bold", hint: "Portrait · QR on both sides", landscape: false },
  { key: "landscape", label: "Option C: Landscape", hint: "Landscape · QR on the front", landscape: true },
];

export function isCardDesign(value: string): value is CardDesign {
  return CARD_DESIGNS.some((d) => d.key === value);
}

// What the pupil's card QR holds. The gate scanner (attendance/gate.ts) reads "PUPIL:" as one
// pupil, "FAMILY:" as a family card.
export const PUPIL_PREFIX = "PUPIL:";
export function pupilQrPayload(qrToken: string): string {
  return `${PUPIL_PREFIX}${qrToken}`;
}
// S23 staff cards: "STAFF:<token>". The gate names the staff member but records no attendance
// (staff arrivals are not part of S23).
export const STAFF_PREFIX = "STAFF:";
export function staffQrPayload(qrToken: string): string {
  return `${STAFF_PREFIX}${qrToken}`;
}
export function mayUseStaffCards(actor: Pick<Actor, "school" | "permissions">): boolean {
  return actor.school.features.idCards && actor.permissions.has("staff.manage");
}
// "TB" for Tunde Balogun, from a full name (staff have one name field).
export function initialsOfName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  return initialsOf(words[0] ?? "", words.length > 1 ? words[words.length - 1] : "");
}
export function newCardToken(): string {
  return randomBytes(18).toString("base64url");
}

// Figma column "Card": Printed, Not printed, Lost, reissued.
export type CardStatus = "not_printed" | "printed" | "reissued";
export const CARD_STATUS_LABEL: Record<CardStatus, string> = { not_printed: "Not printed", printed: "Printed", reissued: "Lost, reissued" };

export function cardStatus(card: { printCount: number; replacesId: string | null } | null): CardStatus {
  if (!card) return "not_printed";
  if (card.replacesId) return "reissued";
  return card.printCount > 0 ? "printed" : "not_printed";
}

// "Jul 2027": the month the school year's last term closes (Figma "Valid to").
export function validTo(lastCloseOn: string | null): string {
  if (!lastCloseOn) return "";
  const [y, m] = lastCloseOn.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}

// "AO" for Amina Okafor: printed on the card when there is no photo.
export function initialsOf(firstName: string, lastName: string): string {
  return `${firstName.trim()[0] ?? ""}${lastName.trim()[0] ?? ""}`.toUpperCase();
}

// Bulk photos: a file is named by the pupil's School ID. "/" cannot be in a file name, so
// "WIS-2022-0412.jpg", "WIS_2022_0412.png" and "wis20220412.jpg" all match WIS/2022/0412.
export function schoolIdKey(value: string): string {
  return value
    .replace(/\.(jpe?g|png)$/i, "")
    .replace(/[^a-z0-9]/gi, "")
    .toUpperCase();
}
