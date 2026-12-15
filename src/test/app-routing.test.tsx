import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { allStays } from "@/features/explore/inventory";
import { personas } from "@/features/explore/personas";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it.each([
    "/admin",
    "/admin/login",
    "/admin/users",
    "/admin/profile",
    "/staff",
    "/staff/login",
    "/staff/properties",
    "/staff/profile",
    "/owner",
    "/owner/login",
    "/owner/profile",
    "/corporate/login",
    "/corporate/dashboard",
    "/corporate/profile",
    "/corporate/invite/abcdefghijklmnopqrstuvwxyz0123456789ABCD",
    "/login",
    "/account",
    "/admin/properties",
    "/admin/inventory",
    "/admin/enquiries",
    "/admin/quotes",
    "/admin/invoices",
    "/admin/bookings",
    "/admin/relocation",
    "/admin/owners",
    "/admin/tasks",
    "/admin/reports",
    "/admin/settings",
    "/",
    "/explore",
    "/relocate",
    "/companies",
    "/explore/search",
    "/explore/saved",
    "/explore/trips",
    "/explore/corporate",
    "/explore/for-owners",
    "/explore/booking",
    "/login",
    "/account",
    ...allStays().map((s) => `/explore/stay/${s.id}`),
    ...personas.map((p) => `/journeys/${p.slug}`),
  ])("matches %s instead of falling back to not found", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes(path);
    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
