import type { Role } from "@prisma/client";
import { z } from "zod";
import { PORTAL_ROLES } from "../auth/permissions.js";

const PHONE_REGEX = /^\+?[0-9][0-9\s()-]{6,18}[0-9]$/;

export const emailSchema = z
  .string({ required_error: "Email is required" })
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(255, "Email must be at most 255 characters");

/** Login keeps the legacy 8-character minimum so existing admin passwords still work. */
const loginPasswordSchema = z
  .string({ required_error: "Password is required" })
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");

/** New passwords must be 10+ characters and contain a letter and a digit. */
export const newPasswordSchema = z
  .string({ required_error: "Password is required" })
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password must be at most 128 characters")
  .refine(
    (v) => /[A-Za-z]/.test(v) && /[0-9]/.test(v),
    "Password must include a letter and a number",
  );

export const nameSchema = z
  .string({ required_error: "Name is required" })
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(100, "Name must be at most 100 characters");

export const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_REGEX, "Enter a valid phone number (7–20 digits)");

export const portalSchema = z.enum(
  Object.keys(PORTAL_ROLES) as [keyof typeof PORTAL_ROLES, ...Array<keyof typeof PORTAL_ROLES>],
);

export const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

export const portalLoginSchema = loginSchema.extend({ portal: portalSchema });

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema.nullable().optional(),
  password: newPasswordSchema,
});

export const updateProfileSchema = z
  .object({
    name: nameSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    preferredArea: z.string().max(100).nullable().optional(),
    monthlyBudget: z.string().max(20).nullable().optional(),
    dailyBudgetBand: z.string().max(40).nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: "Provide at least one field to update" });

export const changePasswordSchema = z.object({
  currentPassword: loginPasswordSchema,
  newPassword: newPasswordSchema,
});

export const acceptInvitationSchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{32,128}$/, "Invitation link is invalid"),
  name: nameSchema,
  phone: phoneSchema.nullable().optional(),
  password: newPasswordSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: Role;
  permissions: string[];
}
