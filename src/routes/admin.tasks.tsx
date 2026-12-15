import { createFileRoute } from "@tanstack/react-router";
import { TasksPage } from "@/features/admin/operations";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/admin/tasks")({
  head: () => ({
    ...exploreHead(
      "Operations tasks — local training",
      "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
    ),
    meta: [
      ...exploreHead(
        "Operations tasks — local training",
        "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
      ).meta,
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: TasksPage,
});
