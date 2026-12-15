import { createFileRoute } from "@tanstack/react-router";
import { SavedPage } from "@/features/explore/account-pages";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/explore/saved")({
  head: () =>
    exploreHead(
      "Saved stays & comparison",
      "Shortlist and compare TOLIV stays before requesting your stay.",
    ),
  component: SavedPage,
});
