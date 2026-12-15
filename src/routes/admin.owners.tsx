import { createFileRoute } from "@tanstack/react-router";
import { OwnersPage } from "@/features/admin/operations";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/admin/owners")({
  head: () => ({
    ...exploreHead(
      "Owner onboarding — local training",
      "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
    ),
    meta: [
      ...exploreHead(
        "Owner onboarding — local training",
        "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
      ).meta,
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: OwnersPage,
});
