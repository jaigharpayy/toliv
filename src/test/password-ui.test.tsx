import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PasswordInput } from "@/components/password-input";
import { ProfilePanel } from "@/features/auth/profile-panel";
import type { SessionUser } from "@/features/auth/api";

const user = (role: SessionUser["role"]): SessionUser => ({
  id: "675400000000000000000009",
  email: "person@toliv.test",
  role,
  portal: "staff",
  isActive: true,
  name: "Test Person",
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
});

describe("password fields", () => {
  it("are hidden by default and toggle with an accessible button", () => {
    render(
      <label>
        Password
        <PasswordInput id="pw" defaultValue="secret-123" />
      </label>,
    );
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("removes self-service password change for staff and owners", () => {
    render(
      <ProfilePanel
        user={user("COMPANY_STAFF")}
        onUpdated={() => {}}
        passwordMode="managed"
      />,
    );
    expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change password" })).not.toBeInTheDocument();
    expect(screen.getByText(/managed by a TOLIV administrator/)).toBeInTheDocument();
  });

  it("keeps password change for customers and admins", () => {
    render(<ProfilePanel user={user("CUSTOMER")} onUpdated={() => {}} />);
    expect(screen.getByLabelText("Current password")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("New password")).toHaveAttribute("type", "password");
    expect(screen.getAllByRole("button", { name: "Show password" })).toHaveLength(2);
  });
});
