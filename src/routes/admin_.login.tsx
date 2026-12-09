import { createFileRoute } from "@tanstack/react-router";
import { AdminLoginPage } from "@/features/admin/login";
import { loginSearch } from "@/features/auth/portals";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead(
  "Operations sign in",
  "Sign in to TOLIV operations as an admin, company staff member or property owner.",
);

export const Route = createFileRoute("/admin_/login")({
  validateSearch: loginSearch("operations"),
  head: () => ({
    ...headMeta,
    meta: [...headMeta.meta, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: OperationsLoginRoute,
});

function OperationsLoginRoute() {
  const { as } = Route.useSearch();
  return <AdminLoginPage initial={as} />;
}
