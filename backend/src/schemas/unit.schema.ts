import { UnitKind } from "@prisma/client";
import { z } from "zod";
import { isIsoDate, nightsBetween } from "../utils/dates.js";
import { objectIdSchema } from "../utils/slug.js";
import { roomOptionSchema } from "./property.schema.js";

export const unitKindSchema = z.nativeEnum(UnitKind);
export const isoDateSchema = z
  .string()
  .trim()
  .refine(isIsoDate, "Date must be a valid YYYY-MM-DD calendar date");

export const createUnitSchema = z.object({
  propertyId: objectIdSchema,
  name: z
    .string({ required_error: "Unit name is required" })
    .trim()
    .min(2, "Unit name must be at least 2 characters")
    .max(80, "Unit name must be at most 80 characters"),
  roomOption: roomOptionSchema,
  kind: unitKindSchema.default(UnitKind.ROOM),
  capacity: z
    .number({ required_error: "Capacity is required" })
    .int("Capacity must be a whole number")
    .min(1, "Capacity must be at least 1")
    .max(50, "Capacity must be at most 50"),
  isActive: z.boolean().default(true),
});

export const updateUnitSchema = createUnitSchema
  .omit({ propertyId: true })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const unitQuerySchema = z.object({
  propertyId: objectIdSchema.optional(),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export const archiveUnitSchema = z.object({
  archived: z.boolean(),
});

export function validateBlockDates(from: string, to: string, ctx: z.RefinementCtx) {
  const nights = nightsBetween(from, to);
  if (nights < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["to"],
      message: "End date (to) must be after start date (from)",
    });
  } else if (nights > 366) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["to"],
      message: "Block range cannot exceed 366 nights",
    });
  }
}

export const createUnitBlockSchema = z
  .object({
    unitId: objectIdSchema,
    from: isoDateSchema,
    to: isoDateSchema,
    blockedQuantity: z
      .number({ required_error: "Blocked quantity is required" })
      .int("Blocked quantity must be a whole number")
      .min(1, "Blocked quantity must be at least 1")
      .max(50, "Blocked quantity must be at most 50"),
    reason: z
      .string({ required_error: "Block reason is required" })
      .trim()
      .min(2, "Block reason must be at least 2 characters")
      .max(300, "Block reason must be at most 300 characters"),
  })
  .superRefine((data, ctx) => validateBlockDates(data.from, data.to, ctx));

export const updateUnitBlockSchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    blockedQuantity: z.number().int().min(1).max(50).optional(),
    reason: z.string().trim().min(2).max(300).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const inventoryQuerySchema = z.object({
  propertyId: objectIdSchema.optional(),
  unitId: objectIdSchema.optional(),
  from: isoDateSchema.optional(),
  days: z.coerce.number().int().min(1).max(60).default(14),
});

export type CreateUnitInput = z.infer<typeof createUnitSchema>;
export type UpdateUnitInput = z.infer<typeof updateUnitSchema>;
export type CreateUnitBlockInput = z.infer<typeof createUnitBlockSchema>;
export type UpdateUnitBlockInput = z.infer<typeof updateUnitBlockSchema>;
