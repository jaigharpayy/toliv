import { createFileRoute } from "@tanstack/react-router";
import { StaffProfilePage } from "@/features/portals/staff";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Profile — TOLIV Staff", "Your staff profile.");

export const Route = createFileRoute("/staff/profile")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: StaffProfilePage,
});
