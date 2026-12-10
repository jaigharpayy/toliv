import { Role } from "@prisma/client";
import { z } from "zod";
import { PERMISSION_KEYS } from "../auth/permissions.js";
import { objectIdSchema } from "../utils/slug.js";
import { emailSchema, nameSchema, newPasswordSchema, phoneSchema } from "./auth.schema.js";

const DOMAIN_REGEX = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const permissionsSchema = z
  .array(z.enum(PERMISSION_KEYS as [string, ...string[]]))
  .max(PERMISSION_KEYS.length);

/** Roles an ADMIN may create directly. ADMIN, CUSTOMER and CORPORATE_EMPLOYEE cannot be created here. */
export const managedRoleSchema = z.enum([Role.COMPANY_STAFF, Role.PROPERTY_OWNER]);

export const createUserSchema = z
  .object({
    role: managedRoleSchema,
    email: emailSchema,
    name: nameSchema,
    phone: phoneSchema.nullable().optional(),
    password: newPasswordSchema,
    permissions: permissionsSchema.default([]),
    propertyIds: z.array(objectIdSchema).max(200).default([]),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.role !== Role.COMPANY_STAFF && d.permissions.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["permissions"],
        message: "Only company staff can hold permissions",
      });
    }
    if (d.role !== Role.PROPERTY_OWNER && d.propertyIds.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["propertyIds"],
        message: "Only property owners can be assigned properties",
      });
    }
  });

export const updateUserSchema = z
  .object({
    name: nameSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    isActive: z.boolean().optional(),
    password: newPasswordSchema.optional(),
    permissions: permissionsSchema.optional(),
    propertyIds: z.array(objectIdSchema).max(200).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: "Provide at least one field to update" });

export const inviteCorporateSchema = z
  .object({
    email: emailSchema,
    name: nameSchema,
    companyName: z.string().trim().min(2, "Company name is required").max(120),
    companyDomain: z
      .string()
      .trim()
      .toLowerCase()
      .regex(DOMAIN_REGEX, "Enter the company email domain, e.g. example.com"),
  })
  .strict()
  .superRefine((d, ctx) => {
    const emailDomain = d.email.split("@")[1] ?? "";
    if (emailDomain !== d.companyDomain && !emailDomain.endsWith(`.${d.companyDomain}`)) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "The employee email must belong to the company domain",
      });
    }
  });

/** Customers are not part of User Management, so they cannot be filtered for. */
export const userQuerySchema = z.object({
  role: z
    .enum([Role.ADMIN, Role.COMPANY_STAFF, Role.PROPERTY_OWNER, Role.CORPORATE_EMPLOYEE])
    .optional(),
  q: z.string().trim().max(100).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  invitation: z.enum(["pending", "accepted", "none"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(50),
});
