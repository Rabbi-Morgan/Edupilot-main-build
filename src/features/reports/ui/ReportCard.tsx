// Picks the card layout set for the class's level (Results → Report schemes).
import type { ClassCards, PupilCard } from "../cards";
import { ClassicCard } from "./ClassicCard";
import { EarlyYearsCard } from "./EarlyYearsCard";
import { LandscapeCard } from "./LandscapeCard";

export function ReportCard({ data, card }: { data: ClassCards; card: PupilCard }) {
  switch (data.layout) {
    case "early_years":
      return <EarlyYearsCard data={data} card={card} />;
    case "landscape":
      return <LandscapeCard data={data} card={card} />;
    case "subject_comments":
      return <ClassicCard data={data} card={card} withComments />;
    default:
      return <ClassicCard data={data} card={card} withComments={false} />;
  }
}
