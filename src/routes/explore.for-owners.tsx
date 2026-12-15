import { createFileRoute } from "@tanstack/react-router";
import { OwnersPage } from "@/features/explore/owner-landing";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/explore/for-owners")({
  head: () =>
    exploreHead(
      "Host a longer stay",
      "Share locality, room type and capacity, then send an owner enquiry through official TOLIV contact.",
    ),
  component: OwnersPage,
});
