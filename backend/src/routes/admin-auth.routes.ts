import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { getEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { requireAdmin } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import { loginSchema, type AuthenticatedUser } from "../schemas/auth.schema.js";
import { authCookieOptions, signAuthToken } from "../utils/auth.js";

// Constant-time fallback hash used when no user record exists for an email.
const DUMMY_PASSWORD_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO9M4o/5I3m0f4Y7x2w2N9bY3z2kW1f9W";

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: {
    error: "Too many login attempts. Try again later.",
    code: "RATE_LIMITED",
  },
});

export const adminAuthRouter = Router();

adminAuthRouter.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      role: true,
      isActive: true,
    },
  });

  const passwordValid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || !passwordValid) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  if (!user.isActive) {
    throw new HttpError(403, "ACCOUNT_INACTIVE", "Account is inactive");
  }

  if (user.role !== Role.ADMIN) {
    throw new HttpError(403, "FORBIDDEN", "Admin access required");
  }

  const safeUser: AuthenticatedUser = {
    id: user.id,
    email: user.email,
    role: user.role,
  };

  const token = signAuthToken(safeUser);
  const { COOKIE_NAME } = getEnv();

  res.cookie(COOKIE_NAME, token, authCookieOptions(false));
  res.status(200).json({ user: safeUser });
});

adminAuthRouter.post("/logout", (_req, res) => {
  const { COOKIE_NAME } = getEnv();
  res.clearCookie(COOKIE_NAME, authCookieOptions(true));
  res.status(200).json({ ok: true });
});

adminAuthRouter.get("/me", ...requireAdmin, (req, res) => {
  res.status(200).json({ user: req.authUser });
});
