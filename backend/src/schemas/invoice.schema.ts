import { z } from "zod";
import { objectIdSchema } from "../utils/slug.js";

export const createInvoiceSchema = z.object({
  bookingId: objectIdSchema,
  notes: z.string().max(2000).nullable().optional(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export const recordPaymentSchema = z.object({
  invoiceId: objectIdSchema,
  idempotencyKey: z.string().min(8).max(128),
  amountPaise: z.number().int().min(1),
  method: z.string().max(100).optional(),
  reference: z.string().max(200).optional(),
  notes: z.string().max(500).optional(),
});

export const recordRefundSchema = z.object({
  invoiceId: objectIdSchema,
  idempotencyKey: z.string().min(8).max(128),
  amountPaise: z.number().int().min(1),
  method: z.string().max(100).optional(),
  reference: z.string().max(200).optional(),
  notes: z.string().max(500).optional(),
  refundKind: z.enum(["CHARGE", "SECURITY_DEPOSIT"]),
});

export const INVOICE_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["ISSUED", "CANCELLED"],
  ISSUED: ["PARTIALLY_PAID", "PAID", "CANCELLED"],
  PARTIALLY_PAID: ["PAID", "CANCELLED"],
  PAID: [],
  CANCELLED: [],
};

export function canTransitionInvoice(from: string, to: string): boolean {
  return (INVOICE_TRANSITIONS[from] ?? []).includes(to);
}
