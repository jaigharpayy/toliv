import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminLoginPage } from "@/features/admin/login";
import { AdminLayout } from "@/features/admin/ui";

describe("Admin login and session gate", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  function renderAt(initialPath: string) {
    const rootRoute = createRootRoute();
    const homeRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      component: () => <div>Home</div>,
    });
    const adminLoginRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/admin/login",
      component: AdminLoginPage,
    });
    const adminRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/admin",
      component: AdminLayout,
    });
    const adminIndexRoute = createRoute({
      getParentRoute: () => adminRoute,
      path: "/",
      component: () => <div>Admin Overview</div>,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([
        homeRoute,
        adminLoginRoute,
        adminRoute.addChildren([adminIndexRoute]),
      ]),
      history: createMemoryHistory({ initialEntries: [initialPath] }),
    });

    return render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  }

  it("renders admin login form when unauthenticated and signs in on valid submit", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "UNAUTHORIZED" }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: { id: "u1", email: "toliv.admin@gmail.com", role: "ADMIN" },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: { id: "u1", email: "toliv.admin@gmail.com", role: "ADMIN" },
          }),
          { status: 200 },
        ),
      );

    renderAt("/admin/login");

    fireEvent.click(await screen.findByRole("combobox", { name: "Login as" }));
    fireEvent.click(await screen.findByRole("option", { name: "Admin" }));
    const emailInput = screen.getByLabelText("Email");
    const passwordInput = screen.getByLabelText("Password");

    fireEvent.change(emailInput, { target: { value: "toliv.admin@gmail.com" } });
    fireEvent.change(passwordInput, { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(screen.getByText("Operations console")).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({
          portal: "admin",
          email: "toliv.admin@gmail.com",
          password: "12345678",
        }),
      }),
    );
  });

  it("shows server error on invalid credentials", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "UNAUTHORIZED" }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Invalid email or password" }), { status: 401 }),
      );

    renderAt("/admin/login");

    fireEvent.click(await screen.findByRole("combobox", { name: "Login as" }));
    fireEvent.click(await screen.findByRole("option", { name: "Admin" }));
    const emailInput = screen.getByLabelText("Email");
    const passwordInput = screen.getByLabelText("Password");

    fireEvent.change(emailInput, { target: { value: "toliv.admin@gmail.com" } });
    fireEvent.change(passwordInput, { target: { value: "wrongpass" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
  });

  it("redirects unauthenticated /admin visit to /admin/login", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ code: "UNAUTHORIZED" }), { status: 401 }),
    );

    renderAt("/admin");

    expect(
      await screen.findByRole("heading", { name: "Sign in to TOLIV Operations" }),
    ).toBeInTheDocument();
  });
});
