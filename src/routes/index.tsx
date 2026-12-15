import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/features/explore/landing";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/")({
  head: () =>
    exploreHead(
      "A home for everything life brings next",
      "New city. New chapter. Somewhere to call home. Discover furnished stays for life’s transitions in Bengaluru.",
    ),
  component: LandingPage,
});
