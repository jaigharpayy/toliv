import { createFileRoute } from "@tanstack/react-router";
import { CorporateLayout } from "@/features/portals/corporate";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Corporate portal", "TOLIV corporate employee portal.");

export const Route = createFileRoute("/corporate")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: CorporateLayout,
});
