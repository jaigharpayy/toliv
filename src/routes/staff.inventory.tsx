import { createFileRoute } from "@tanstack/react-router";
import { StaffInventoryPage } from "@/features/operations/portal-pages";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Rooms & availability — TOLIV Staff", "TOLIV operations workspace.");

export const Route = createFileRoute("/staff/inventory")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: StaffInventoryPage,
});
