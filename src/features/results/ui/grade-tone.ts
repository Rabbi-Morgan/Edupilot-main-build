// The chip colour of a grade (Figma A07.1, A07.3): the top band green, the second blue, the
// rest amber, and red below the pass mark. The letter is always printed too, so the meaning
// survives black-and-white printing. Shared by the score sheet (S7) and report cards (S8).
import type { ChipTone } from "@/components/StatusChip/StatusChip";
import type { SchemeBand } from "@/db/schema";

export function gradeTone(grade: string, total: number | null, bands: SchemeBand[], passMark: number): ChipTone {
  if (total === null) return "neutral";
  if (total < passMark) return "danger";
  const index = bands.findIndex((b) => b.grade === grade);
  return index === 0 ? "success" : index === 1 ? "info" : "warning";
}
