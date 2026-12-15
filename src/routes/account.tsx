import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { CustomerAccountPage, type AccountView } from "@/features/portals/customer";
import { exploreHead } from "@/lib/explore-meta";

const accountSearch = z.object({
  view: z
    .enum(["profile", "password", "preferences", "requests", "quotes", "bookings", "invoices"])
    .catch("profile"),
});

export const Route = createFileRoute("/account")({
  validateSearch: accountSearch,
  head: () =>
    exploreHead("Your account", "Manage your TOLIV customer profile and on-device preferences."),
  component: AccountRoute,
});

function AccountRoute() {
  const { view } = Route.useSearch();
  return <CustomerAccountPage view={view as AccountView} />;
}
