import { createFileRoute } from "@tanstack/react-router";
import { OwnerInventoryPage } from "@/features/operations/portal-pages";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Rooms & availability — TOLIV Owner", "TOLIV operations workspace.");

export const Route = createFileRoute("/owner/inventory")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: OwnerInventoryPage,
});
