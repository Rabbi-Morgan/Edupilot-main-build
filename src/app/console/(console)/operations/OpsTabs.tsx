// The tabs under Operations (Figma P04: health, backups and drills, releases, hosting and alerts).
import { FilterChips } from "@/components/FilterChips/FilterChips";

const TABS = [
  { href: "/console/operations", label: "System health" },
  { href: "/console/operations/backups", label: "Backups and drills" },
  { href: "/console/operations/releases", label: "Releases" },
  { href: "/console/operations/hosting", label: "Hosting and alerts" },
];

export function OpsTabs({ active }: { active: string }) {
  return <FilterChips label="Operations" items={TABS.map((t) => ({ ...t, active: t.href === active }))} />;
}
