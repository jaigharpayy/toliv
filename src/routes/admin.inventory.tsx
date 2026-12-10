import { createFileRoute } from "@tanstack/react-router";
import { AdminInventoryPage } from "@/features/operations/portal-pages";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Rooms & availability — TOLIV Admin", "TOLIV operations workspace.");

export const Route = createFileRoute("/admin/inventory")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminInventoryPage,
});
