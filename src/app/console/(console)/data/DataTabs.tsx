// The two pages under Data and erasure (Figma P06 side menu: Exports, Erasure requests).
import { FilterChips } from "@/components/FilterChips/FilterChips";

export function DataTabs({ active }: { active: "exports" | "erasure" }) {
  return (
    <FilterChips
      label="Data and erasure"
      items={[
        { href: "/console/data", label: "Exports", active: active === "exports" },
        { href: "/console/data/erasure", label: "Erasure requests", active: active === "erasure" },
      ]}
    />
  );
}
