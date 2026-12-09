import { createFileRoute } from "@tanstack/react-router";
import { StaffOverviewPage } from "@/features/portals/staff";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Staff overview", "Your TOLIV staff access.");

export const Route = createFileRoute("/staff/")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: StaffOverviewPage,
});
