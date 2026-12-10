import { z } from "zod";
import { objectIdSchema } from "../utils/slug.js";

export const confirmBookingSchema = z.object({
  quoteId: objectIdSchema,
});

export const extendBookingSchema = z.object({
  newCheckOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedUpdatedAt: z.string(),
});

export const cancelBookingSchema = z.object({
  reason: z.string().min(1).max(500),
  expectedUpdatedAt: z.string(),
});

export const BOOKING_TRANSITIONS: Record<string, string[]> = {
  CONFIRMED: ["CHECKED_IN", "CANCELLED"],
  CHECKED_IN: ["CHECKED_OUT"],
  CHECKED_OUT: [],
  CANCELLED: [],
  EXTENDED: ["CHECKED_IN", "CANCELLED"],
};

export function canTransitionBooking(from: string, to: string): boolean {
  return (BOOKING_TRANSITIONS[from] ?? []).includes(to);
}
