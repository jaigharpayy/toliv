import { createFileRoute } from "@tanstack/react-router";
import { RelocatePage, validateRelocateSearch } from "@/features/explore/relocation";
import { exploreHead } from "@/lib/explore-meta";

export const Route = createFileRoute("/relocate")({
  validateSearch: validateRelocateSearch,
  head: () =>
    exploreHead(
      "Your first 14 days",
      "Plan a 14-night relocation stay near work, compare funding pathways and review monthly PG guidance without payment.",
    ),
  component: RelocatePage,
});
