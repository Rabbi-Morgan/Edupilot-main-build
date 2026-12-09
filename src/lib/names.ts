// How to greet someone by name. Guardian names often start with a title ("Mrs Adaeze Okafor");
// Figma A09 greets "Hello, Mrs Yusuf", so a title keeps the surname. Otherwise the first name.
const TITLES = new Set(["mr", "mrs", "ms", "miss", "dr", "prof", "chief", "alhaji", "alhaja", "pastor", "rev", "engr", "barr"]);

export function greetingName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length > 1 && TITLES.has(parts[0].toLowerCase().replace(/\.$/, ""))) return `${parts[0]} ${parts[parts.length - 1]}`;
  return parts[0] ?? fullName;
}
