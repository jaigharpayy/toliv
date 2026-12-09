import { createFileRoute } from "@tanstack/react-router";
import { AdminLoginPage } from "@/features/admin/login";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead(
  "Admin sign in",
  "Sign in to the TOLIV admin operations console.",
);

export const Route = createFileRoute("/admin_/login")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminLoginPage,
});
