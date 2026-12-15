import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { prisma } from "../db/prisma.js";
import {
  accountLimiter,
  authenticate,
  clearSession,
  formatUser,
  hashInvitationToken,
  hashPassword,
  issueSession,
  loadPublicUser,
  loginLimiter,
  publicUserSelect,
  revokeSessions,
} from "../auth/session.js";
import { readSessionToken, requireAuth, requireRole } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  acceptInvitationSchema,
  changePasswordSchema,
  portalLoginSchema,
  registerSchema,
  updateProfileSchema,
} from "../schemas/auth.schema.js";
import { verifyAuthToken } from "../utils/auth.js";

export const authRouter = Router();

/** Shared logout: revokes the session server-side when the token is still valid. */
export async function logoutHandler(
  req: import("express").Request,
  res: import("express").Response,
) {
  const token = readSessionToken(req);
  const payload = token ? verifyAuthToken(token) : null;
  if (payload) {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { tokenVersion: true },
    });
    if (user && (user.tokenVersion ?? 0) === payload.ver) {
      await revokeSessions(payload.sub);
    }
  }
  clearSession(res);
  res.status(200).json({ ok: true });
}

authRouter.post("/login", loginLimiter, async (req, res) => {
  const { email, password, portal } = portalLoginSchema.parse(req.body);
  const { user, tokenVersion } = await authenticate(email, password, portal);
  issueSession(res, user, tokenVersion);
  res.status(200).json({ user });
});

authRouter.post("/logout", logoutHandler);

authRouter.get("/me", requireAuth, async (req, res) => {
  res.status(200).json({ user: await loadPublicUser(req.authUser!.id) });
});

authRouter.patch("/me", requireAuth, async (req, res) => {
  const input = updateProfileSchema.parse(req.body);
  const monthly = input.monthlyBudget === undefined ? undefined : Number(input.monthlyBudget);
  const dailyBudget =
    monthly === undefined
      ? undefined
      : Number.isFinite(monthly) && monthly >= 0
        ? (monthly / 30).toFixed(2)
        : null;
  const row = await prisma.user.update({
    where: { id: req.authUser!.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.preferredArea !== undefined ? { preferredArea: input.preferredArea } : {}),
      ...(input.monthlyBudget !== undefined ? { monthlyBudget: input.monthlyBudget } : {}),
      ...(dailyBudget !== undefined ? { dailyBudget } : {}),
      ...(input.dailyBudgetBand !== undefined ? { dailyBudgetBand: input.dailyBudgetBand } : {}),
    },
    select: publicUserSelect,
  });
  res.status(200).json({ user: formatUser(row) });
});

/**
 * Changing the password signs out every other session and re-issues this one.
 * COMPANY_STAFF and PROPERTY_OWNER passwords are managed only by an ADMIN
 * (PATCH /api/admin/users/:id), so those roles are refused here.
 */
authRouter.post(
  "/me/password",
  accountLimiter,
  requireAuth,
  requireRole(Role.ADMIN, Role.CUSTOMER, Role.CORPORATE_EMPLOYEE),
  async (req, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const existing = await prisma.user.findUnique({
      where: { id: req.authUser!.id },
      select: { id: true, role: true, passwordHash: true },
    });
    if (!existing || !(await bcrypt.compare(currentPassword, existing.passwordHash))) {
      throw new HttpError(400, "INVALID_PASSWORD", "Current password is incorrect");
    }
    await prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash: await hashPassword(newPassword) },
    });
    const version = await revokeSessions(existing.id);
    issueSession(res, existing, version);
    res.status(200).json({ ok: true });
  },
);

/** Customer self-registration. The role is fixed server-side and cannot be supplied. */
authRouter.post("/register", accountLimiter, async (req, res) => {
  const input = registerSchema.parse(req.body);
  const exists = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (exists) {
    throw new HttpError(
      409,
      "EMAIL_IN_USE",
      "An account with this email already exists. Sign in instead.",
    );
  }
  const row = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: Role.CUSTOMER,
      isActive: true,
      name: input.name,
      phone: input.phone ?? null,
      permissions: [],
      tokenVersion: 0,
      lastLoginAt: new Date(),
    },
    select: publicUserSelect,
  });
  issueSession(res, row, 0);
  res.status(201).json({ user: formatUser(row) });
});

async function findPendingInvitation(token: string) {
  const user = await prisma.user.findFirst({
    where: {
      role: Role.CORPORATE_EMPLOYEE,
      invitation: { is: { tokenHash: hashInvitationToken(token) } },
    },
    select: {
      id: true,
      email: true,
      name: true,
      companyName: true,
      isActive: true,
      invitation: true,
    },
  });
  if (!user || !user.invitation || user.invitation.acceptedAt) {
    throw new HttpError(
      404,
      "INVITATION_INVALID",
      "This invitation link is invalid or already used",
    );
  }
  if (user.invitation.expiresAt.getTime() < Date.now()) {
    throw new HttpError(
      410,
      "INVITATION_EXPIRED",
      "This invitation has expired. Ask your administrator for a new one.",
    );
  }
  return user;
}

authRouter.get("/invitations/:token", accountLimiter, async (req, res) => {
  const token = String(req.params["token"] ?? "");
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
    throw new HttpError(
      404,
      "INVITATION_INVALID",
      "This invitation link is invalid or already used",
    );
  }
  const invite = await findPendingInvitation(token);
  res.status(200).json({
    invitation: {
      email: invite.email,
      name: invite.name,
      companyName: invite.companyName,
      expiresAt: invite.invitation!.expiresAt,
    },
  });
});

authRouter.post("/invitations/accept", accountLimiter, async (req, res) => {
  const input = acceptInvitationSchema.parse(req.body);
  const invite = await findPendingInvitation(input.token);
  const version = 0;
  const row = await prisma.user.update({
    where: { id: invite.id },
    data: {
      name: input.name,
      phone: input.phone ?? null,
      passwordHash: await hashPassword(input.password),
      isActive: true,
      tokenVersion: version,
      lastLoginAt: new Date(),
      invitation: { set: { ...invite.invitation!, acceptedAt: new Date() } },
    },
    select: publicUserSelect,
  });
  issueSession(res, row, version);
  res.status(200).json({ user: formatUser(row) });
});
