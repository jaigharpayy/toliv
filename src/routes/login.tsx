import { createFileRoute } from "@tanstack/react-router";
import { loginSearch } from "@/features/auth/portals";
import { CustomerLoginPage } from "@/features/portals/customer";
import { exploreHead } from "@/lib/explore-meta";

export const Route = createFileRoute("/login")({
  validateSearch: loginSearch("customer"),
  head: () =>
    exploreHead(
      "Sign in",
      "Sign in to TOLIV as a customer or corporate employee, or create an account.",
    ),
  component: CustomerLoginRoute,
});

function CustomerLoginRoute() {
  const { as } = Route.useSearch();
  return <CustomerLoginPage initial={as} />;
}
