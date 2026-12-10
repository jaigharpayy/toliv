import crypto from "node:crypto";
import { Role, type User } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { Response } from "express";
import rateLimit from "express-rate-limit";
import { getEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/error.js";
import { authCookieOptions, signAuthToken } from "../utils/auth.js";
import { effectivePermissions, PORTAL_ROLES, ROLE_PORTAL, type Portal } from "./permissions.js";

export const BCRYPT_ROUNDS = 12;

// Constant-time fallback hash used when no user record exists for an email.
const DUMMY_PASSWORD_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO9M4o/5I3m0f4Y7x2w2N9bY3z2kW1f9W";

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function authRateLimiter(max: number, message: string) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test",
    message: { error: message, code: "RATE_LIMITED" },
  });
}

export const loginLimiter = authRateLimiter(20, "Too many login attempts. Try again later.");
export const accountLimiter = authRateLimiter(10, "Too many attempts. Try again later.");

/** Fields that are safe to return to the account holder or an ADMIN. Never includes secrets. */
export const publicUserSelect = {
  id: true,
  email: true,
  role: true,
  isActive: true,
  name: true,
  phone: true,
  permissions: true,
  companyName: true,
  companyDomain: true,
  preferredArea: true,
  monthlyBudget: true,
  dailyBudget: true,
  dailyBudgetBand: true,
  invitation: { select: { expiresAt: true, acceptedAt: true } },
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

type PublicUserRow = Pick<
  User,
  | "id"
  | "email"
  | "role"
  | "isActive"
  | "name"
  | "phone"
  | "permissions"
  | "companyName"
  | "companyDomain"
  | "preferredArea"
  | "monthlyBudget"
  | "dailyBudget"
  | "dailyBudgetBand"
  | "lastLoginAt"
  | "createdAt"
  | "updatedAt"
> & { invitation: { expiresAt: Date; acceptedAt: Date | null } | null };

export function formatUser(row: PublicUserRow) {
  const monthly = row.monthlyBudget == null ? Number.NaN : Number(row.monthlyBudget);
  const derivedDaily = Number.isFinite(monthly) && monthly >= 0 ? (monthly / 30).toFixed(2) : null;
  const pending = Boolean(row.invitation && !row.invitation.acceptedAt);
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    portal: ROLE_PORTAL[row.role],
    isActive: row.isActive,
    name: row.name ?? null,
    phone: row.phone ?? null,
    permissions: effectivePermissions({ role: row.role, permissions: row.permissions ?? [] }),
    companyName: row.companyName ?? null,
    companyDomain: row.companyDomain ?? null,
    preferredArea: row.preferredArea ?? null,
    monthlyBudget: row.monthlyBudget ?? null,
    dailyBudget: row.dailyBudget ?? derivedDaily,
    dailyBudgetBand: row.dailyBudgetBand ?? null,
    invitationPending: pending,
    invitationExpiresAt: pending ? row.invitation!.expiresAt : null,
    lastLoginAt: row.lastLoginAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type PublicUser = ReturnType<typeof formatUser>;

export function hashPassword(password: string) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/** An unusable password hash for accounts that have not set a password yet. */
export async function unusablePasswordHash() {
  return hashPassword(crypto.randomBytes(32).toString("base64url"));
}

export function newInvitationToken() {
  const token = crypto.randomBytes(32).toString("base64url");
  return { token, tokenHash: hashInvitationToken(token) };
}

export function hashInvitationToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Verifies credentials for one portal. Wrong password and unknown email share one
 * response; the portal mismatch is only revealed after the password is verified.
 */
export async function authenticate(email: string, password: string, portal: Portal) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      role: true,
      isActive: true,
      passwordHash: true,
      tokenVersion: true,
      invitation: { select: { acceptedAt: true } },
    },
  });

  const passwordValid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || !passwordValid) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }
  if (user.invitation && !user.invitation.acceptedAt) {
    throw new HttpError(403, "INVITATION_PENDING", "Accept your invitation before signing in");
  }
  if (!user.isActive) {
    throw new HttpError(403, "ACCOUNT_INACTIVE", "Account is inactive");
  }
  if (user.role !== PORTAL_ROLES[portal]) {
    throw new HttpError(403, "WRONG_PORTAL", "The selected role does not match this account", {
      portal: [ROLE_PORTAL[user.role]],
    });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
    select: publicUserSelect,
  });
  return { user: formatUser(updated), tokenVersion: user.tokenVersion ?? 0 };
}

export function issueSession(
  res: Response,
  user: { id: string; role: Role },
  tokenVersion: number,
) {
  const { COOKIE_NAME } = getEnv();
  res.cookie(COOKIE_NAME, signAuthToken(user, tokenVersion), authCookieOptions(false));
}

export function clearSession(res: Response) {
  const { COOKIE_NAME } = getEnv();
  res.clearCookie(COOKIE_NAME, authCookieOptions(true));
}

/** Invalidates every session previously issued to the user; returns the new version. */
export async function revokeSessions(userId: string): Promise<number> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { tokenVersion: true },
  });
  const next = (existing?.tokenVersion ?? 0) + 1;
  await prisma.user.update({ where: { id: userId }, data: { tokenVersion: next } });
  return next;
}

export async function loadPublicUser(id: string) {
  const row = await prisma.user.findUnique({ where: { id }, select: publicUserSelect });
  if (!row) throw new HttpError(404, "NOT_FOUND", "Account not found");
  return formatUser(row);
}
