import { createFileRoute } from "@tanstack/react-router";
import { ActualReportsPage } from "@/features/operations/dashboard-page";
export const Route = createFileRoute("/admin/reports")({
  head: () => ({
    meta: [
      { title: "Reports — TOLIV Admin" },
      { name: "description", content: "Operational reports for TOLIV administrators." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ActualReportsPage,
});
