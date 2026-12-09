import { Router } from "express";
import { authenticate, issueSession, loadPublicUser, loginLimiter } from "../auth/session.js";
import { requireAdmin } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import { loginSchema } from "../schemas/auth.schema.js";
import { logoutHandler } from "./auth.routes.js";

/**
 * Backward-compatible admin session endpoints. They share the central auth service
 * with `/api/auth` and only accept ADMIN accounts.
 */
export const adminAuthRouter = Router();

adminAuthRouter.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  try {
    const { user, tokenVersion } = await authenticate(email, password, "admin");
    issueSession(res, user, tokenVersion);
    res.status(200).json({ user });
  } catch (err) {
    if (err instanceof HttpError && err.code === "WRONG_PORTAL") {
      throw new HttpError(403, "FORBIDDEN", "Admin access required");
    }
    throw err;
  }
});

adminAuthRouter.post("/logout", logoutHandler);

adminAuthRouter.get("/me", ...requireAdmin, async (req, res) => {
  res.status(200).json({ user: await loadPublicUser(req.authUser!.id) });
});
