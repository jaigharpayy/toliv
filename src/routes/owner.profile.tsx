import { createFileRoute } from "@tanstack/react-router";
import { OwnerProfilePage } from "@/features/portals/owner";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Profile — TOLIV Owners", "Your owner profile.");

export const Route = createFileRoute("/owner/profile")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: OwnerProfilePage,
});
