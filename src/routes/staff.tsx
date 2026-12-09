import { createFileRoute } from "@tanstack/react-router";
import { StaffLayout } from "@/features/portals/staff";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Staff portal", "TOLIV company staff portal.");

export const Route = createFileRoute("/staff")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: StaffLayout,
});
