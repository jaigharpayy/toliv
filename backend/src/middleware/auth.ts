import { Role } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { getEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import {
  effectivePermissions,
  type OwnerPermission,
  hasPermission,
  type Permission,
  type PermissionResource,
} from "../auth/permissions.js";
import type { AuthenticatedUser } from "../schemas/auth.schema.js";
import { verifyAuthToken } from "../utils/auth.js";
import { HttpError } from "./error.js";

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export function readSessionToken(req: Request): string | null {
  const { COOKIE_NAME } = getEnv();
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const token = cookies?.[COOKIE_NAME];
  return typeof token === "string" && token ? token : null;
}

/** Verifies the session cookie, its version (revocation) and the account's current state. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readSessionToken(req);
  if (!token) {
    return next(new HttpError(401, "UNAUTHORIZED", "Authentication required"));
  }

  const payload = verifyAuthToken(token);
  if (!payload) {
    return next(new HttpError(401, "UNAUTHORIZED", "Invalid or expired session"));
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
      permissions: true,
      tokenVersion: true,
    },
  });

  // A role change or revocation invalidates every token issued before it.
  if (!user || user.role !== payload.role || (user.tokenVersion ?? 0) !== payload.ver) {
    return next(new HttpError(401, "UNAUTHORIZED", "Invalid or expired session"));
  }

  if (!user.isActive) {
    return next(new HttpError(403, "ACCOUNT_INACTIVE", "Account is inactive"));
  }

  req.authUser = {
    id: user.id,
    email: user.email,
    role: user.role,
    permissions: effectivePermissions({ role: user.role, permissions: user.permissions ?? [] }),
  };

  next();
}

/** Attaches the session user when a valid session exists; anonymous requests continue. */
export function optionalAuth(req: Request, res: Response, next: NextFunction) {
  if (!readSessionToken(req)) return next();
  requireAuth(req, res, (err?: unknown) => {
    if (err) delete req.authUser;
    next();
  }).catch(next);
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return next(new HttpError(401, "UNAUTHORIZED", "Authentication required"));
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      return next(new HttpError(403, "FORBIDDEN", "Insufficient permissions"));
    }

    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return next(new HttpError(401, "UNAUTHORIZED", "Authentication required"));
    }
    if (!hasPermission(req.authUser, permission)) {
      return next(new HttpError(403, "FORBIDDEN", "Insufficient permissions"));
    }
    next();
  };
}

/** GET/HEAD need `<resource>.read`; any other method needs `<resource>.write`. */
export function requireResourcePermission(resource: PermissionResource) {
  return (req: Request, res: Response, next: NextFunction) => {
    const action = req.method === "GET" || req.method === "HEAD" ? "read" : "write";
    return requirePermission(`${resource}.${action}` as Permission)(req, res, next);
  };
}

/** ADMIN only: account management and admin-console session checks. */
export const requireAdmin = [requireAuth, requireRole(Role.ADMIN)];

/** Operations API used by ADMIN and permitted COMPANY_STAFF. */
export function requireOperations(resource: PermissionResource) {
  return [
    requireAuth,
    requireRole(Role.ADMIN, Role.COMPANY_STAFF),
    requireResourcePermission(resource),
  ];
}

/**
 * Owner portal gate. The session's effective owner permissions must include the key;
 * record filtering by ownerId stays in each route.
 */
export function requireOwnerPermission(permission: OwnerPermission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return next(new HttpError(401, "UNAUTHORIZED", "Authentication required"));
    }
    if (
      req.authUser.role !== Role.PROPERTY_OWNER ||
      !req.authUser.permissions.includes(permission)
    ) {
      return next(new HttpError(403, "FORBIDDEN", "Insufficient permissions"));
    }
    next();
  };
}
