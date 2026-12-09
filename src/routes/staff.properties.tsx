import { createFileRoute } from "@tanstack/react-router";
import { StaffPropertiesPage } from "@/features/portals/staff";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead(
  "Properties — TOLIV Staff",
  "Properties available to your staff account.",
);

export const Route = createFileRoute("/staff/properties")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: StaffPropertiesPage,
});
