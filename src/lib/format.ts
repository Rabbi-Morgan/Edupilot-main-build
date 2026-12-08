// Date formatting shared by every page, so dates look the same everywhere.
// Uses the server's time zone for now; the school's own time zone becomes a setting in S2
// (see docs/BACKLOG.md).

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

// "8 Dec 2026, 14:02"
export function formatDateTime(date: Date | null | undefined): string {
  return date ? dateTime.format(date) : "—";
}

// "Today, 14:02", "Yesterday, 09:10" or "3 Dec 2026, 16:40" — as in the Figma tables.
export function formatWhen(date: Date | null | undefined, now = new Date()): string {
  if (!date) return "Never";
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = date.getTime();
  if (t >= dayStart) return `Today, ${time}`;
  if (t >= dayStart - 24 * 60 * 60 * 1000) return `Yesterday, ${time}`;
  return formatDateTime(date);
}

// "14 Sep 2026" from a calendar date stored as "2026-09-14". Read as UTC so the day never
// shifts with the server's time zone.
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function formatDay(isoDate: string | null | undefined): string {
  return isoDate ? day.format(new Date(`${isoDate}T00:00:00Z`)) : "—";
}
