// Reads the events out of an .ics file (iCalendar, RFC 5545): what Google Calendar, Outlook
// and Apple Calendar export. Plain text, so no library (owner's choice: no third-party
// service). Only what a school calendar needs: title, dates, times, place, notes, category.
// Repeating events (RRULE) are read as their first date only; the check step says so.

export type IcsEvent = {
  // Position in the file, so problems can say "event 12".
  index: number;
  summary: string;
  startsOn: string;
  endsOn: string;
  startTime: string;
  endTime: string;
  location: string;
  description: string;
  categories: string;
  repeats: boolean;
};

// Long lines are folded: a line starting with a space or tab continues the previous one.
function unfold(text: string): string[] {
  const lines: string[] = [];
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    if ((raw.startsWith(" ") || raw.startsWith("\t")) && lines.length) lines[lines.length - 1] += raw.slice(1);
    else lines.push(raw);
  }
  return lines;
}

function unescape(value: string): string {
  return value.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();
}

// "20261012" or "20261012T090000" (with or without Z) → date and "09:00".
// Times in UTC (Z) are shown as written: Nigerian schools are on one time zone (WAT) and a
// school calendar export rarely uses UTC for school-day events.
function readDateTime(value: string): { date: string; time: string } | null {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}Z?)?$/.exec(value.trim());
  if (!match) return null;
  return { date: `${match[1]}-${match[2]}-${match[3]}`, time: match[4] ? `${match[4]}:${match[5]}` : "" };
}

function dayBefore(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Returns the events, or a problem per event that cannot be read.
export function parseIcs(text: string): { events: IcsEvent[]; problems: { index: number; title: string; problem: string }[] } {
  const lines = unfold(text);
  if (!lines.some((l) => l.trim().toUpperCase() === "BEGIN:VCALENDAR")) {
    throw new Error("not-ics");
  }
  const events: IcsEvent[] = [];
  const problems: { index: number; title: string; problem: string }[] = [];
  let current: Record<string, { params: string; value: string }> | null = null;
  let index = 0;

  for (const line of lines) {
    const upper = line.trim().toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      current = {};
      index += 1;
      continue;
    }
    if (upper === "END:VEVENT" && current) {
      const summary = unescape(current.SUMMARY?.value ?? "");
      const start = current.DTSTART ? readDateTime(current.DTSTART.value) : null;
      const endRaw = current.DTEND ? readDateTime(current.DTEND.value) : null;
      if (!start) {
        problems.push({ index, title: summary || "(no title)", problem: "No start date" });
      } else {
        // An all-day DTEND is the day after the last day (RFC 5545), so step back one day.
        let endsOn = start.date;
        let endTime = "";
        if (endRaw) {
          if (!start.time && !endRaw.time) endsOn = endRaw.date > start.date ? dayBefore(endRaw.date) : start.date;
          else {
            endsOn = endRaw.date;
            endTime = endRaw.time;
          }
        }
        events.push({
          index,
          summary,
          startsOn: start.date,
          endsOn,
          startTime: start.time,
          endTime,
          location: unescape(current.LOCATION?.value ?? ""),
          description: unescape(current.DESCRIPTION?.value ?? ""),
          categories: unescape(current.CATEGORIES?.value ?? ""),
          repeats: Boolean(current.RRULE),
        });
      }
      current = null;
      continue;
    }
    if (!current) continue;
    // NAME;PARAM=x:value — the value may itself contain colons (e.g. a URL).
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const [name, ...params] = line.slice(0, colon).split(";");
    current[name.toUpperCase()] = { params: params.join(";"), value: line.slice(colon + 1) };
  }
  return { events, problems };
}
