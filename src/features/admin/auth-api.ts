export interface AdminUser {
  id: string;
  email: string;
  role: "ADMIN" | "USER";
}

export type AdminSessionState =
  | { status: "authenticated"; user: AdminUser }
  | { status: "unauthenticated" }
  | { status: "unreachable"; message: string };

export function apiUrl(path: string): string {
  const rawBase = import.meta.env["VITE_API_BASE_URL"];
  const base = typeof rawBase === "string" ? rawBase.trim().replace(/\/+$/, "") : "";
  return `${base}${path}`;
}

export async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      credentials: "include",
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new Error("Unable to reach the backend API server.");
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    // Handled below if response is non-JSON.
  }

  if (!response.ok) {
    const details = payload["details"];
    if (details && typeof details === "object" && !Array.isArray(details)) {
      const firstDetail = Object.values(details as Record<string, unknown>)
        .flat()
        .find((item): item is string => typeof item === "string" && item.trim().length > 0);
      if (firstDetail) {
        throw new Error(firstDetail);
      }
    }
    const message =
      typeof payload["error"] === "string" && payload["error"].trim()
        ? payload["error"]
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }

  return payload as T;
}

function isAdminUser(value: unknown): value is AdminUser {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate["id"] === "string" &&
    typeof candidate["email"] === "string" &&
    candidate["role"] === "ADMIN"
  );
}

export async function fetchAdminMe(): Promise<AdminSessionState> {
  try {
    const response = await fetch(apiUrl("/api/admin/auth/me"), {
      method: "GET",
      credentials: "include",
    });

    if (response.status === 401 || response.status === 403) {
      return { status: "unauthenticated" };
    }

    if (!response.ok) {
      return {
        status: "unreachable",
        message: "Unable to verify admin session right now.",
      };
    }

    const payload = (await response.json()) as { user?: unknown };
    return isAdminUser(payload.user)
      ? { status: "authenticated", user: payload.user }
      : { status: "unauthenticated" };
  } catch {
    return {
      status: "unreachable",
      message: "Admin API server is unreachable. Ensure the backend server is running.",
    };
  }
}

export async function loginAdmin(email: string, password: string): Promise<AdminUser> {
  const payload = await apiJson<{ user?: unknown }>("/api/admin/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

  if (!isAdminUser(payload.user)) {
    throw new Error("Unexpected response from admin auth server.");
  }

  return payload.user;
}

export async function logoutAdmin(): Promise<void> {
  try {
    await fetch(apiUrl("/api/admin/auth/logout"), {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Best-effort cookie clear; caller still returns to sign-in screen.
  }
}
