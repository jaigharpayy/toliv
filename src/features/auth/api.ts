import { apiJson, apiUrl } from "@/features/admin/auth-api";

export const ROLES = [
  "ADMIN",
  "COMPANY_STAFF",
  "PROPERTY_OWNER",
  "CUSTOMER",
  "CORPORATE_EMPLOYEE",
] as const;
export type Role = (typeof ROLES)[number];
export type Portal = "admin" | "staff" | "owner" | "customer" | "corporate";

export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  portal: Portal;
  isActive: boolean;
  name: string | null;
  phone: string | null;
  permissions: string[];
  companyName: string | null;
  companyDomain: string | null;
  preferredArea: string | null;
  monthlyBudget: string | null;
  dailyBudget?: string | null;
  dailyBudgetBand: string | null;
  invitationPending: boolean;
  invitationExpiresAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SessionState =
  | { status: "authenticated"; user: SessionUser }
  | { status: "unauthenticated" }
  | { status: "unreachable"; message: string };

function isSessionUser(value: unknown): value is SessionUser {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v["id"] === "string" &&
    typeof v["email"] === "string" &&
    typeof v["role"] === "string" &&
    (ROLES as readonly string[]).includes(v["role"])
  );
}

/** Reads the current session. Never throws: network failures map to "unreachable". */
export async function fetchSession(): Promise<SessionState> {
  try {
    const response = await fetch(apiUrl("/api/auth/me"), { method: "GET", credentials: "include" });
    if (response.status === 401 || response.status === 403) return { status: "unauthenticated" };
    if (!response.ok) {
      return { status: "unreachable", message: "Unable to verify your session right now." };
    }
    const payload = (await response.json()) as { user?: unknown };
    return isSessionUser(payload.user)
      ? { status: "authenticated", user: payload.user }
      : { status: "unauthenticated" };
  } catch {
    return {
      status: "unreachable",
      message: "The TOLIV server is unreachable. Try again shortly.",
    };
  }
}

function expectUser(payload: { user?: unknown }): SessionUser {
  if (!isSessionUser(payload.user)) throw new Error("Unexpected response from the server.");
  return payload.user;
}

export async function signIn(portal: Portal, email: string, password: string) {
  return expectUser(
    await apiJson<{ user?: unknown }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ portal, email, password }),
    }),
  );
}

export async function signOut(): Promise<void> {
  try {
    await fetch(apiUrl("/api/auth/logout"), { method: "POST", credentials: "include" });
  } catch {
    // The cookie is httpOnly; if the server is unreachable the caller still leaves the portal.
  }
}

export async function registerCustomer(input: {
  name: string;
  email: string;
  phone: string | null;
  password: string;
}) {
  return expectUser(
    await apiJson<{ user?: unknown }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  );
}

export async function updateProfile(input: {
  name?: string;
  phone?: string | null;
  preferredArea?: string | null;
  monthlyBudget?: string | null;
  dailyBudgetBand?: string | null;
}) {
  return expectUser(
    await apiJson<{ user?: unknown }>("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  );
}

export async function changePassword(currentPassword: string, newPassword: string) {
  await apiJson("/api/auth/me/password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export interface InvitationPreview {
  email: string;
  name: string | null;
  companyName: string | null;
  expiresAt: string;
}

export async function fetchInvitation(token: string) {
  const data = await apiJson<{ invitation: InvitationPreview }>(
    `/api/auth/invitations/${encodeURIComponent(token)}`,
  );
  return data.invitation;
}

export async function acceptInvitation(input: {
  token: string;
  name: string;
  phone: string | null;
  password: string;
}) {
  return expectUser(
    await apiJson<{ user?: unknown }>("/api/auth/invitations/accept", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  );
}

/** Mirrors the server rule so users see the requirement before submitting. */
export function newPasswordError(password: string): string {
  if (password.length < 10) return "Password must be at least 10 characters.";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must include a letter and a number.";
  }
  return "";
}
