import { createFileRoute } from "@tanstack/react-router";
import { AdminDashboardPage } from "@/features/operations/admin-dashboard";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/admin/")({
  head: () => ({
    ...exploreHead(
      "Operations overview — local training",
      "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
    ),
    meta: [
      ...exploreHead(
        "Operations overview — local training",
        "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
      ).meta,
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminDashboardPage,
});
