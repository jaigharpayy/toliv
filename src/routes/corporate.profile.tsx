import { createFileRoute } from "@tanstack/react-router";
import { CorporateProfilePage } from "@/features/portals/corporate";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Profile — TOLIV Corporate", "Your corporate employee profile.");

export const Route = createFileRoute("/corporate/profile")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: CorporateProfilePage,
});
