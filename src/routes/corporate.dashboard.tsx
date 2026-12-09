import { createFileRoute } from "@tanstack/react-router";
import { CorporateDashboardPage } from "@/features/portals/corporate";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Corporate dashboard", "Your TOLIV corporate account.");

export const Route = createFileRoute("/corporate/dashboard")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: CorporateDashboardPage,
});
