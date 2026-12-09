import { createFileRoute } from "@tanstack/react-router";
import { OwnerLayout } from "@/features/portals/owner";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Owner portal", "TOLIV property owner portal.");

export const Route = createFileRoute("/owner")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: OwnerLayout,
});
