import { apiJson } from "./auth-api";
import type { Role, SessionUser } from "@/features/auth/api";

export interface ManagedUser extends SessionUser {
  propertyIds: string[];
}

export interface PermissionDefinition {
  key: string;
  label: string;
  group: string;
}

export async function listUsers(filters: { role?: Role | ""; q?: string } = {}) {
  const params = new URLSearchParams();
  if (filters.role) params.set("role", filters.role);
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  const query = params.toString();
  return (await apiJson<{ users: ManagedUser[] }>(`/api/admin/users${query ? `?${query}` : ""}`))
    .users;
}

export async function listPermissionDefinitions() {
  return (await apiJson<{ permissions: PermissionDefinition[] }>("/api/admin/users/permissions"))
    .permissions;
}

export async function createUser(input: {
  role: "COMPANY_STAFF" | "PROPERTY_OWNER";
  email: string;
  name: string;
  phone: string | null;
  password: string;
  permissions: string[];
  propertyIds: string[];
}) {
  return (
    await apiJson<{ user: ManagedUser }>("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(input),
    })
  ).user;
}

export async function updateUser(
  id: string,
  input: {
    name?: string;
    phone?: string | null;
    isActive?: boolean;
    password?: string;
    permissions?: string[];
    propertyIds?: string[];
  },
) {
  return (
    await apiJson<{ user: ManagedUser }>(`/api/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    })
  ).user;
}

export async function revokeUserSessions(id: string) {
  await apiJson(`/api/admin/users/${id}/revoke-sessions`, { method: "POST" });
}

export async function inviteCorporateEmployee(input: {
  email: string;
  name: string;
  companyName: string;
  companyDomain: string;
}) {
  return apiJson<{ user: ManagedUser; invitationToken: string }>("/api/admin/users/invitations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function reissueInvitation(id: string) {
  return apiJson<{ user: ManagedUser; invitationToken: string }>(
    `/api/admin/users/${id}/invitation`,
    {
      method: "POST",
    },
  );
}

export function invitationLink(token: string) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/corporate/invite/${token}`;
}
