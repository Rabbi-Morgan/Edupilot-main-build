// The colour themes a school can pick (Figma "Brand" collection modes). The colours
// themselves live in src/styles/tokens.css under [data-theme="…"].
// Kept apart from profile.ts so client components can import it without database code.
export const THEMES = [
  { key: "indigo", label: "Indigo" },
  { key: "teal", label: "Teal" },
  { key: "rose", label: "Rose" },
] as const;
export type Theme = (typeof THEMES)[number]["key"];
