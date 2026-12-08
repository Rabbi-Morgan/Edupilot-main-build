// The school levels classes and subjects belong to. A fixed list: every Nigerian school
// in scope uses these four (Figma A03.3 groups subjects the same way). Order = display order.
export const LEVELS = [
  { key: "early_years", label: "Early years" },
  { key: "primary", label: "Primary" },
  { key: "junior_secondary", label: "Junior secondary" },
  { key: "senior_secondary", label: "Senior secondary" },
] as const;

export type Level = (typeof LEVELS)[number]["key"];

export function isLevel(value: string): value is Level {
  return LEVELS.some((l) => l.key === value);
}

export function levelLabel(key: string): string {
  return LEVELS.find((l) => l.key === key)?.label ?? key;
}
