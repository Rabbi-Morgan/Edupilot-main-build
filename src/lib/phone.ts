// Phone numbers are stored as digits only, Nigerian style: "08035550142".
// "+234 803 555 0142", "234-803-555-0142" and "0803 555 0142" are all the same number,
// which matters because siblings are grouped into one family by their guardian's phone.

export function normalizePhone(input: string): string {
  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("234") && digits.length === 13) digits = `0${digits.slice(3)}`;
  return digits;
}

export function isValidPhone(normalized: string): boolean {
  return /^\d{10,14}$/.test(normalized);
}

// "08035550142" → "0803 555 0142" (as in the Figma tables).
export function formatPhone(normalized: string): string {
  return /^\d{11}$/.test(normalized)
    ? `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`
    : normalized;
}
