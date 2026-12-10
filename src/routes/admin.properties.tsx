import { createFileRoute } from "@tanstack/react-router";
import { PropertiesPage } from "@/features/admin/properties-page";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead(
  "Properties — TOLIV Admin",
  "Manage live TOLIV properties, room options, policies, and amenities.",
);

export const Route = createFileRoute("/admin/properties")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminPropertiesPage,
});

function AdminPropertiesPage() {
  return <PropertiesPage operationalView />;
}
