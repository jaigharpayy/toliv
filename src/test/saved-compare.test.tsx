import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { SavedPage } from "@/features/explore/account-pages";
import { DemoProvider } from "@/features/explore/demo-state";
import { allStays } from "@/features/explore/inventory";

function renderSavedPage() {
  const rootRoute = createRootRoute();
  const savedRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/explore/saved",
    component: SavedPage,
  });
  const stayRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/explore/stay/$id",
    component: () => null,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([savedRoute, stayRoute]),
    history: createMemoryHistory({ initialEntries: ["/explore/saved"] }),
  });

  return render(
    <QueryClientProvider client={new QueryClient()}>
      <DemoProvider>
        <RouterProvider router={router} />
      </DemoProvider>
    </QueryClientProvider>,
  );
}

describe("Compare your fit listing links", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders a simple arrow link button in each compared listing table header", async () => {
    const compared = allStays().slice(0, 2);
    localStorage.setItem(
      "toliv-plans-v2",
      JSON.stringify({
        saved: [],
        compare: compared.map((stay) => stay.id),
        trips: [],
      }),
    );

    renderSavedPage();

    const table = await screen.findByRole("table");
    const headers = within(table).getAllByRole("columnheader");

    for (const stay of compared) {
      const header = headers.find((cell) => cell.textContent?.includes(stay.name));
      expect(header).toBeDefined();
      const link = within(header!).getByRole("link", { name: `View ${stay.name}` });
      expect(link.getAttribute("href")).toContain(`/explore/stay/${stay.id}`);
      expect(within(header!).getByRole("button", { name: "Remove" })).toBeInTheDocument();
    }
  });
});
