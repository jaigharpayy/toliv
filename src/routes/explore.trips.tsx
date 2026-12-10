import { createFileRoute, redirect } from "@tanstack/react-router";
import { TripsPage } from "@/features/explore/account-pages";
import { exploreHead } from "@/lib/explore-meta";
import { fetchSession } from "@/features/auth/api";

export const Route = createFileRoute("/explore/trips")({
  head: () =>
    exploreHead(
      "My stay plans",
      "Review unsent stay and tour plans saved on this device and continue with official TOLIV contact.",
    ),
  async beforeLoad() {
    const session = await fetchSession();
    if (session.status !== "authenticated") {
      throw redirect({ to: "/login", replace: true });
    }
  },
  component: TripsPage,
});
