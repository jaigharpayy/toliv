import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UsersPage } from "@/features/admin/users-page";

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

const row = (id: string, role: string, email: string) => ({
  id,
  email,
  role,
  portal: "admin",
  isActive: true,
  name: email.split("@")[0],
  phone: null,
  permissions: [],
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
  propertyIds: [],
});

describe("Admin User Management", () => {
  it("has no Customer role filter and keeps admins read-only", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input).includes("/permissions")
        ? json({ permissions: [] })
        : json({
            users: [
              row("a1", "ADMIN", "admin@toliv.test"),
              row("s1", "COMPANY_STAFF", "staff@toliv.test"),
            ],
          }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <UsersPage />
      </QueryClientProvider>,
    );
    const filter = screen.getByLabelText("Filter by role") as HTMLSelectElement;
    const options = Array.from(filter.options).map((o) => o.textContent);
    expect(options).toEqual([
      "All roles",
      "Admin",
      "Company staff",
      "Property owner",
      "Corporate employee",
    ]);
    const adminRow = (await screen.findByText("admin@toliv.test")).closest("tr")!;
    expect(within(adminRow).getByText("Read-only")).toBeInTheDocument();
    expect(within(adminRow).queryByRole("button")).not.toBeInTheDocument();
    const staffRow = screen.getByText("staff@toliv.test").closest("tr")!;
    expect(
      within(staffRow).getByRole("button", { name: "Edit staff@toliv.test" }),
    ).toBeInTheDocument();
  });
});
