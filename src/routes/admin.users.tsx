import { createFileRoute } from "@tanstack/react-router";
import { UsersPage } from "@/features/admin/users-page";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead(
  "Users — TOLIV Admin",
  "Manage staff, owner and corporate accounts and permissions.",
);

export const Route = createFileRoute("/admin/users")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: UsersPage,
});
