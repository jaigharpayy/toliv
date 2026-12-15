import { createFileRoute } from "@tanstack/react-router";
import { RelocationPage } from "@/features/admin/operations";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/admin/relocation")({
  head: () => ({
    ...exploreHead(
      "Relocation cohorts — local training",
      "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
    ),
    meta: [
      ...exploreHead(
        "Relocation cohorts — local training",
        "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
      ).meta,
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: RelocationPage,
});
