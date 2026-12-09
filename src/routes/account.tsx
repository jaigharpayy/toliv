import { createFileRoute } from "@tanstack/react-router";
import { CustomerAccountPage } from "@/features/portals/customer";
import { exploreHead } from "@/lib/explore-meta";

export const Route = createFileRoute("/account")({
  head: () =>
    exploreHead("Your account", "Manage your TOLIV customer profile and on-device preferences."),
  component: CustomerAccountPage,
});
