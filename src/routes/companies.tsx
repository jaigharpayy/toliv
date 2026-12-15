import { createFileRoute } from "@tanstack/react-router";
import { CompaniesPage } from "@/features/explore/companies";
import { exploreHead } from "@/lib/explore-meta";

export const Route = createFileRoute("/companies")({
  head: () =>
    exploreHead(
      "Relocation stays for HR & People Ops",
      "Propose a 14-night arrival window, funding pathway and allowance, then send a company enquiry through official TOLIV contact.",
    ),
  component: CompaniesPage,
});
