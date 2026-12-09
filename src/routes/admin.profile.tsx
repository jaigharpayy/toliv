import { createFileRoute } from "@tanstack/react-router";
import { AdminProfilePage } from "@/features/admin/profile-page";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Profile — TOLIV Admin", "Your administrator profile.");

export const Route = createFileRoute("/admin/profile")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminProfilePage,
});
