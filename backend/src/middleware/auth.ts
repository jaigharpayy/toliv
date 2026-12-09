import { Role } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { getEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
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

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const { COOKIE_NAME } = getEnv();
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const token = cookies?.[COOKIE_NAME];

  if (typeof token !== "string" || !token) {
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
    },
  });

  if (!user) {
    return next(new HttpError(401, "UNAUTHORIZED", "Invalid or expired session"));
  }

  if (!user.isActive) {
    return next(new HttpError(403, "ACCOUNT_INACTIVE", "Account is inactive"));
  }

  req.authUser = {
    id: user.id,
    email: user.email,
    role: user.role,
  };

  next();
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

export const requireAdmin = [requireAuth, requireRole(Role.ADMIN)];
