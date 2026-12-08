// Month arithmetic for the calendar pages. Months are "YYYY-MM" strings in the URL
// (?month=2026-12), days are "YYYY-MM-DD". Worked out in UTC so no day is lost to clocks.

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isMonth(value: string | undefined): value is string {
  return Boolean(value && MONTH.test(value));
}

export function monthOf(isoDay: string): string {
  return isoDay.slice(0, 7);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function firstDay(month: string): string {
  return `${month}-01`;
}

export function lastDay(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

// The weeks shown on a month grid: Monday first (Figma A13.d1), including the days of the
// previous and next month that fill the first and last week.
export function monthWeeks(month: string): string[][] {
  const start = new Date(`${firstDay(month)}T00:00:00Z`);
  // getUTCDay: Sunday 0 … Saturday 6. Step back to Monday.
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const end = new Date(`${lastDay(month)}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + ((7 - end.getUTCDay()) % 7));
  const weeks: string[][] = [];
  for (const day = start; day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    if ((day.getUTCDay() + 6) % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push(day.toISOString().slice(0, 10));
  }
  return weeks;
}

// "MON 7 DEC" (Figma A13.m1 agenda headings) and "7 Dec".
export function agendaHeading(isoDay: string): string {
  const d = new Date(`${isoDay}T00:00:00Z`);
  return d
    .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .replace(",", "")
    .toUpperCase();
}

export function shortDay(isoDay: string): string {
  return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

// "All day", "10:00", "10:00 to 12:00", "7 Dec to 11 Dec".
export function whenText(e: { startsOn: string; endsOn: string; startTime: string; endTime: string }): string {
  const days = e.endsOn !== e.startsOn ? `${shortDay(e.startsOn)} to ${shortDay(e.endsOn)}` : "";
  const time = e.startTime ? (e.endTime ? `${e.startTime} to ${e.endTime}` : e.startTime) : days ? "" : "All day";
  return [days, time].filter(Boolean).join(" · ");
}

// "Monday 7 December 2026", for screen readers on the month grid.
export function longDay(isoDay: string): string {
  return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
