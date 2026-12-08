// Short dates for application cards, as Figma A11 writes them: "3 Dec", "14 Dec, 10:00".
export function shortDay(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function dayAndTime(date: Date): string {
  return `${shortDay(date)}, ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

// The value a datetime-local field expects: "2026-12-14T10:00" (server time zone).
export function toDateTimeInput(date: Date | null): string {
  if (!date) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}
