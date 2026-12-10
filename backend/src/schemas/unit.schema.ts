import { UnitBlockState, UnitKind } from "@prisma/client";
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
  /** Stored as integer paise. Daily rate is derived server-side. */
  monthlyRent: z.number().int().min(0).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const updateUnitSchema = createUnitSchema
  .omit({ propertyId: true })
  .partial()
  .extend({ expectedRevision: z.number().int().min(0).optional() })
  .refine((data) => Object.keys(data).some((key) => key !== "expectedRevision"), {
    message: "Provide at least one field to update",
  });

export const bulkCreateUnitSchema = z.object({
  propertyId: objectIdSchema,
  namePrefix: z.string().trim().min(1).max(60),
  startNumber: z.number().int().min(0).max(999999),
  count: z.number().int().min(1).max(100),
  roomOption: roomOptionSchema,
  kind: unitKindSchema.default(UnitKind.ROOM),
  capacity: z.number().int().min(1).max(50),
  monthlyRent: z.number().int().min(0).nullable().optional(),
  isActive: z.boolean().default(true),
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

export const unitBlockStateSchema = z.nativeEnum(UnitBlockState);
const reasonSchema = z
  .string({ required_error: "Reason is required" })
  .trim()
  .min(2, "Reason must be at least 2 characters")
  .max(300, "Reason must be at most 300 characters");
const quantitySchema = z
  .number()
  .int("Blocked quantity must be a whole number")
  .min(0, "Blocked quantity cannot be negative")
  .max(50, "Blocked quantity must be at most 50");

/** Every block takes at least one place. */
export function validateBlockQuantity(quantity: number | undefined, ctx: z.RefinementCtx) {
  if (quantity === undefined || quantity < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["blockedQuantity"],
      message: "Blocked quantity must be at least 1",
    });
  }
}

export const createUnitBlockSchema = z
  .object({
    unitId: objectIdSchema,
    // Availability is automatic; only capacity-removing blocks can be created.
    state: z
      .literal(UnitBlockState.BLOCKED, {
        errorMap: () => ({ message: "Availability is automatic; only blocks can be recorded" }),
      })
      .default(UnitBlockState.BLOCKED),
    from: isoDateSchema,
    to: isoDateSchema,
    blockedQuantity: quantitySchema.optional(),
    reason: reasonSchema,
    expectedRevision: z.number().int().min(0).optional(),
  })
  .superRefine((data, ctx) => {
    validateBlockDates(data.from, data.to, ctx);
    validateBlockQuantity(data.blockedQuantity, ctx);
  })
  .transform((data) => ({ ...data, blockedQuantity: data.blockedQuantity ?? 1 }));

export const updateUnitBlockSchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    blockedQuantity: quantitySchema.optional(),
    reason: reasonSchema.optional(),
    expectedRevision: z.number().int().min(0).optional(),
  })
  .refine((data) => Object.keys(data).some((key) => key !== "expectedRevision"), {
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
export type BulkCreateUnitInput = z.infer<typeof bulkCreateUnitSchema>;
export type CreateUnitBlockInput = z.infer<typeof createUnitBlockSchema>;
export type UpdateUnitBlockInput = z.infer<typeof updateUnitBlockSchema>;
