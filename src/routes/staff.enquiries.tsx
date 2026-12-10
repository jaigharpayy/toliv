import { createFileRoute } from "@tanstack/react-router";
import { StaffEnquiriesPage } from "@/features/operations/portal-pages";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Enquiries — TOLIV Staff", "TOLIV operations workspace.");

export const Route = createFileRoute("/staff/enquiries")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: StaffEnquiriesPage,
});
