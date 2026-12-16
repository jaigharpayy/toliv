import { createFileRoute } from "@tanstack/react-router";
import { StaffOwnerEnquiriesPage } from "@/features/operations/portal-pages";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Owner Enquiries — TOLIV Staff", "TOLIV operations workspace.");

export const Route = createFileRoute("/staff/owner-enquiries")({
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: StaffOwnerEnquiriesPage,
});
