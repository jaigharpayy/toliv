import { z } from "zod";
import { objectIdSchema } from "../utils/slug.js";

const quoteLineSchema = z.object({
  label: z.string().min(1).max(200),
  unitPaise: z.number().int().min(0),
  quantity: z.number().int().min(1),
  taxBps: z.number().int().min(0).max(10000).default(0),
  inclusive: z.boolean().default(false),
});

export const pricingSnapshotSchema = z.object({
  nightlyPaise: z.number().int().min(0),
  depositPaise: z.number().int().min(0),
  nights: z.number().int().min(1),
  quantity: z.number().int().min(1),
  basis: z.string().min(1),
  rentPaise: z.number().int().min(0),
  lines: z.array(quoteLineSchema).min(1),
  discountPaise: z.number().int().min(0),
  netPaise: z.number().int().min(0),
  taxPaise: z.number().int().min(0),
  totalPaise: z.number().int().min(0),
  depositTotal: z.number().int().min(0),
  grandTotal: z.number().int().min(0),
});

export type PricingSnapshotInput = z.infer<typeof pricingSnapshotSchema>;

/**
 * Prisma returns embedded types as JsonValue. This helper casts a stored pricing
 * snapshot to its known type so callers avoid scattering "as any" at every read site.
 * The cast is safe because the value was validated against pricingSnapshotSchema on write.
 */
export function asPricing(value: unknown): PricingSnapshotInput {
  return value as PricingSnapshotInput;
}

export const createQuoteSchema = z
  .object({
    enquiryId: objectIdSchema,
    customerId: objectIdSchema.nullable().optional(),
    propertyId: objectIdSchema,
    unitId: objectIdSchema,
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    guests: z.number().int().min(1).default(1),
    quantity: z.number().int().min(1).default(1),
    pricing: pricingSnapshotSchema,
    terms: z.string().max(2000).nullable().optional(),
    validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    previousId: objectIdSchema.optional(),
  })
  .refine((d) => d.checkOut > d.checkIn, { message: "Check-out must be after check-in" });

export const updateQuoteSchema = z.object({
  pricing: pricingSnapshotSchema.optional(),
  terms: z.string().max(2000).nullable().optional(),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  guests: z.number().int().min(1).optional(),
  quantity: z.number().int().min(1).optional(),
  checkIn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  checkOut: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const QUOTE_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["ISSUED", "CANCELLED"],
  ISSUED: ["ACCEPTED", "REJECTED", "CANCELLED", "SUPERSEDED", "EXPIRED"],
  ACCEPTED: [],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
  SUPERSEDED: [],
};

export function canTransitionQuote(from: string, to: string): boolean {
  return (QUOTE_TRANSITIONS[from] ?? []).includes(to);
}
