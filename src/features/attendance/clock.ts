// "Today" and "now" at the school, in the school's own time zone (School setup → Attendance).
// The server may run in another zone (or UTC), so never use new Date().getHours() for attendance.

export type SchoolClock = { day: string; time: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTime(text: string): boolean {
  return TIME.test(text);
}

export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// The school's date ("2026-12-07") and time ("07:52") at the moment `at`.
export function schoolClock(at: Date, timeZone: string): SchoolClock {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

// "07:52" for a stored scan time, or "" when there is none.
export function timeAt(at: Date | null, timeZone: string): string {
  return at ? schoolClock(at, timeZone).time : "";
}
