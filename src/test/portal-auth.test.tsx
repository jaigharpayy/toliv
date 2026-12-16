import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  useLocation,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Building2, UserRound } from "lucide-react";
import { OperationsLoginPage, PortalLoginForm } from "@/features/auth/portal-login";
import { PortalLayout } from "@/features/auth/portal-layout";
import { loginSearch } from "@/features/auth/portals";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const user = (role: string, permissions: string[] = []) => ({
  id: "675400000000000000000009",
  email: `${role.toLowerCase()}@toliv.test`,
  role,
  portal: "staff",
  isActive: true,
  name: "Test Person",
  phone: null,
  permissions,
  companyName: null,
  companyDomain: null,
  preferredArea: null,
  monthlyBudget: null,
  dailyBudgetBand: null,
  invitationPending: false,
  invitationExpiresAt: null,
  lastLoginAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
});

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{loc.href}</div>;
}

function renderAt(path: string) {
  const root = createRootRoute();
  const opsLogin = createRoute({
    getParentRoute: () => root,
    path: "/admin/login",
    validateSearch: loginSearch("operations"),
    component: function OpsLogin() {
      const { as } = opsLogin.useSearch();
      return (
        <>
          <OperationsLoginPage initial={as} />
          <Where />
        </>
      );
    },
  });
  const customerLogin = createRoute({
    getParentRoute: () => root,
    path: "/login",
    validateSearch: loginSearch("customer"),
    component: function CustomerLogin() {
      const { as } = customerLogin.useSearch();
      return <PortalLoginForm panel="customer" initial={as} />;
    },
  });
  const staff = createRoute({
    getParentRoute: () => root,
    path: "/staff",
    component: () => (
      <PortalLayout
        portal="staff"
        nav={[
          { to: "/staff", label: "Overview", icon: UserRound, exact: true },
          { to: "/staff/profile", label: "Profile", icon: UserRound },
          {
            to: "/staff/properties",
            label: "Properties",
            icon: Building2,
            permission: "properties.read",
          },
        ]}
      />
    ),
  });
  const staffIndex = createRoute({
    getParentRoute: () => staff,
    path: "/",
    component: () => <div>Staff home</div>,
  });
  const home = (p: string, text: string) =>
    createRoute({ getParentRoute: () => root, path: p, component: () => <div>{text}</div> });
  const router = createRouter({
    routeTree: root.addChildren([
      opsLogin,
      customerLogin,
      staff.addChildren([staffIndex]),
      home("/owner", "Owner home"),
      home("/admin", "Admin home"),
      home("/account", "Customer account"),
      home("/corporate/dashboard", "Corporate dashboard"),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function submit(role: string, email = "person@toliv.test") {
  fireEvent.change(await screen.findByLabelText("Login as"), { target: { value: role } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Correct-horse-42" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("two login panels", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("offers exactly Admin, Company Staff and Property Owner on the operations panel", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json({ code: "UNAUTHORIZED" }, 401),
    );
    renderAt("/admin/login");
    const select = await screen.findByLabelText("Login as");
    const labels = Array.from((select as HTMLSelectElement).options)
      .filter((o) => o.value)
      .map((o) => o.textContent);
    expect(labels).toEqual(["Admin", "Company Staff", "Property Owner"]);
    expect(screen.queryByText("Create an account")).not.toBeInTheDocument();
  });

  it("requires a role selection before signing in", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => json({}, 401));
    renderAt("/admin/login");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "a@toliv.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Correct-horse-42" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Select who you are logging in as.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["admin", "ADMIN", "Admin home"],
    ["staff", "COMPANY_STAFF", "Staff home"],
    ["owner", "PROPERTY_OWNER", "Owner home"],
  ])("signs in as %s and lands on its dashboard", async (role, dbRole, landing) => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ code: "UNAUTHORIZED" }, 401))
      .mockImplementation(async () => json({ user: user(dbRole) }));
    renderAt("/admin/login");
    await submit(role);
    expect(await screen.findByText(landing)).toBeInTheDocument();
    const body = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as { portal: string };
    expect(body.portal).toBe(role);
  });

  it.each([
    ["customer", "CUSTOMER", "Customer account"],
    ["corporate", "CORPORATE_EMPLOYEE", "Corporate dashboard"],
  ])("signs in as %s on the customer panel", async (role, dbRole, landing) => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ code: "UNAUTHORIZED" }, 401))
      .mockImplementation(async () => json({ user: user(dbRole) }));
    renderAt("/login");
    await submit(role);
    expect(await screen.findByText(landing)).toBeInTheDocument();
  });

  it("shows the server's wrong-role rejection", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ code: "UNAUTHORIZED" }, 401))
      .mockResolvedValueOnce(
        json({ error: "The selected role does not match this account", code: "WRONG_PORTAL" }, 403),
      );
    renderAt("/admin/login");
    await submit("owner");
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The selected role does not match this account",
      ),
    );
  });

  it("shows registration only when Customer is selected", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json({ code: "UNAUTHORIZED" }, 401),
    );
    renderAt("/login");
    const select = await screen.findByLabelText("Login as");
    expect(screen.queryByText("Create an account")).not.toBeInTheDocument();
    fireEvent.change(select, { target: { value: "corporate" } });
    expect(screen.queryByText("Create an account")).not.toBeInTheDocument();
    expect(screen.getByText(/created by invitation/)).toBeInTheDocument();
    fireEvent.change(select, { target: { value: "customer" } });
    fireEvent.click(screen.getByText("Create an account"));
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    fireEvent.change(select, { target: { value: "corporate" } });
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("preselects the role from ?as=", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json({ code: "UNAUTHORIZED" }, 401),
    );
    renderAt("/login?as=corporate");
    expect(((await screen.findByLabelText("Login as")) as HTMLSelectElement).value).toBe(
      "corporate",
    );
  });

  it("redirects an anonymous staff visit to the operations panel with Staff preselected", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json({ code: "UNAUTHORIZED" }, 401),
    );
    renderAt("/staff");
    const select = (await screen.findByLabelText("Login as")) as HTMLSelectElement;
    expect(select.value).toBe("staff");
    expect(screen.getByTestId("where")).toHaveTextContent("/admin/login?as=staff");
  });

  it("hides nav items without permission and blocks other roles from the staff portal", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json({ user: user("COMPANY_STAFF") }),
    );
    const first = renderAt("/staff");
    expect(await screen.findByText("Staff home")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Properties" })).not.toBeInTheDocument();
    first.unmount();

    vi.spyOn(globalThis, "fetch").mockImplementation(async () => json({ user: user("CUSTOMER") }));
    renderAt("/staff");
    expect(
      await screen.findByRole("heading", { name: "This area is for company staff accounts" }),
    ).toBeInTheDocument();
  });

  it("signs out to the operations panel with the role preselected", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ user: user("COMPANY_STAFF") }))
      .mockResolvedValueOnce(json({ ok: true }))
      .mockImplementation(async () => json({ code: "UNAUTHORIZED" }, 401));
    renderAt("/staff");
    const profileButton = await screen.findByRole("button", { name: "Profile" });
    fireEvent.keyDown(profileButton, { key: "Enter", code: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));
    expect(await screen.findByTestId("where")).toHaveTextContent("/admin/login?as=staff");
  });
});
