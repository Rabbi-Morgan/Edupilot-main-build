// "Primary 5" + arm "A" → "Primary 5A"; "SS 2" + "Science" → "SS 2 Science" (Figma A05.1).
// Used wherever a pupil's class is shown.
export function armDisplayName(className: string, armName: string): string {
  return armName.length <= 2 ? `${className}${armName}` : `${className} ${armName}`;
}
