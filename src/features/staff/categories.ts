// Staff categories and statuses (Figma A19.1 filter chips and Status column).
// Kept apart from the service so client components can import them.
export const STAFF_CATEGORIES = [
  { key: "teaching", label: "Teaching" },
  { key: "administration", label: "Administration" },
  { key: "gate_security", label: "Gate and security" },
  { key: "drivers_support", label: "Drivers and support" },
] as const;

export const STAFF_STATUSES = [
  { key: "active", label: "Active" },
  { key: "on_leave", label: "On leave" },
  { key: "left", label: "Left" },
] as const;

export function categoryLabel(key: string): string {
  return STAFF_CATEGORIES.find((c) => c.key === key)?.label ?? key;
}

export function statusLabel(key: string): string {
  return STAFF_STATUSES.find((s) => s.key === key)?.label ?? key;
}

// S23 Add staff "Employment type" (Figma A19.2).
export const EMPLOYMENT_TYPES = [
  { key: "full_time", label: "Full time" },
  { key: "part_time", label: "Part time" },
  { key: "contract", label: "Contract" },
] as const;
