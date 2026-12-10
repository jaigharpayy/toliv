import { createFileRoute } from "@tanstack/react-router";
import { AdminEnquiriesPage } from "@/features/operations/portal-pages";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Enquiries — TOLIV Admin", "TOLIV operations workspace.");

export const Route = createFileRoute("/admin/enquiries")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminEnquiriesPage,
});
