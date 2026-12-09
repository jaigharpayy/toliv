import { createFileRoute } from "@tanstack/react-router";
import { OwnerPropertiesPage } from "@/features/portals/owner";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead(
  "My properties — TOLIV Owners",
  "Properties linked to your owner account.",
);

export const Route = createFileRoute("/owner/")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: OwnerPropertiesPage,
});
