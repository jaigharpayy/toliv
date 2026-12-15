import { createFileRoute } from "@tanstack/react-router";
import { ProductionSettingsPage } from "@/features/admin/settings-page";
import { exploreHead } from "@/lib/explore-meta";
const head = exploreHead(
  "Settings — TOLIV admin",
  "Zone and locality configuration and server-enforced roles and permissions.",
);
export const Route = createFileRoute("/admin/settings")({
  head: () => ({ ...head, meta: [...head.meta, { name: "robots", content: "noindex, nofollow" }] }),
  component: ProductionSettingsPage,
});
