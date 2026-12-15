import { createFileRoute } from "@tanstack/react-router";
import { CorporatePage } from "@/features/explore/account-pages";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/explore/corporate")({
  head: () =>
    exploreHead(
      "Extended stays for teams",
      "Find furnished team homes in Bengaluru and request an exact longer-stay quote.",
    ),
  component: CorporatePage,
});
