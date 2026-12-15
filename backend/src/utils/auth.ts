import { Role } from "@prisma/client";
import type { CookieOptions } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import { z } from "zod";
import { getEnv } from "../config/env.js";
import type { AuthenticatedUser } from "../schemas/auth.schema.js";

const tokenPayloadSchema = z.object({
  sub: z.string().min(1),
  role: z.nativeEnum(Role),
  // Session version; tokens issued before revocation support carry none and count as 0.
  ver: z.number().int().min(0).default(0),
});

export type AuthTokenPayload = z.infer<typeof tokenPayloadSchema>;

export function signAuthToken(
  user: Pick<AuthenticatedUser, "id" | "role">,
  tokenVersion = 0,
): string {
  const env = getEnv();
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  };
  return jwt.sign({ sub: user.id, role: user.role, ver: tokenVersion }, env.JWT_SECRET, options);
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  try {
    const env = getEnv();
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const parsed = tokenPayloadSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function authCookieOptions(forClear = false): CookieOptions {
  const env = getEnv();
  const secure = env.NODE_ENV === "production" || env.COOKIE_SAME_SITE === "none";
  return {
    httpOnly: true,
    sameSite: env.COOKIE_SAME_SITE,
    secure,
    path: "/",
    ...(forClear ? {} : { maxAge: 7 * 24 * 60 * 60 * 1000 }),
  };
}
