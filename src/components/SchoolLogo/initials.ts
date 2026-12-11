// "Wakefield International School" → "WIS". Small joining words are skipped, at most three
// letters. Used when a school has no logo (or it fails to load).
const SMALL_WORDS = new Set(["of", "and", "the", "for", "&", "de"]);

export function schoolInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s-]+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
  const main = words.filter((w) => !SMALL_WORDS.has(w.toLowerCase()));
  const picked = main.length ? main : words;
  return picked
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}
