import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { LandingPage } from "@/features/explore/landing";
import { DiscoveryPage } from "@/features/explore/discovery";

// Regression guard for the dedicated landing page: `/` must render the brand
// LandingPage while the discovery homepage stays intact at `/explore`.
describe("Landing vs discovery routing", () => {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

  it("resolves `/` to the index route backed by LandingPage", () => {
    const match = router.matchRoutes("/").at(-1);
    expect(match?.routeId).toBe("/");
    expect(router.routesById["/"].options.component).toBe(LandingPage);
  });

  it("keeps the discovery homepage at `/explore`", () => {
    const match = router.matchRoutes("/explore").at(-1);
    expect(match?.routeId).toBe("/explore/");
    expect(router.routesById["/explore/"].options.component).toBe(DiscoveryPage);
  });
});
