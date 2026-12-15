import { createFileRoute } from "@tanstack/react-router";
import { DiscoveryPage } from "@/features/explore/discovery";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/explore/")({
  head: () =>
    exploreHead(
      "Explore stays",
      "New city. New chapter. Somewhere to call home. Discover furnished stays for life’s transitions in Bengaluru.",
    ),
  component: DiscoveryPage,
});
