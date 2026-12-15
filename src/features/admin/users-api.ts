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

export interface UserListResponse {
  users: ManagedUser[];
  total: number;
  page: number;
  pages: number;
  pageSize?: number;
}

/** Keeps older test fixtures/compatible callers safe while the API carries pagination metadata. */
export function normalizeUserList(value: UserListResponse | ManagedUser[]): UserListResponse {
  if (Array.isArray(value)) return { users: value, total: value.length, page: 1, pages: 1 };
  return value;
}

export async function listUsers(
  filters: {
    role?: Role | "";
    q?: string;
    status?: "active" | "inactive";
    invitation?: "pending" | "accepted" | "none";
    page?: number;
  } = {},
) {
  const params = new URLSearchParams();
  if (filters.role) params.set("role", filters.role);
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.status) params.set("status", filters.status);
  if (filters.invitation) params.set("invitation", filters.invitation);
  if (filters.page) params.set("page", String(filters.page));
  const query = params.toString();
  return apiJson<UserListResponse | ManagedUser[]>(
    `/api/admin/users${query ? `?${query}` : ""}`,
  ).then(normalizeUserList);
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
