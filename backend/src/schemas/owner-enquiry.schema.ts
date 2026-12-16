import { OwnerEnquiryStatus } from "@prisma/client";
import { z } from "zod";

export const OWNER_SPACE_TYPES = [
  "PG / co-living",
  "Furnished flat",
  "Studio",
  "Serviced apartment",
  "Hotel room",
] as const;

const phone = z.string().trim().regex(/^\+?[0-9][0-9\s()-]{6,18}[0-9]$/, "Enter a valid phone number");

export const ownerEnquirySubmissionSchema = z.object({
  submissionKey: z.string().trim().regex(/^[A-Za-z0-9-]{16,96}$/),
  spaceType: z.enum(OWNER_SPACE_TYPES),
  locality: z.string().trim().min(2).max(80),
  capacity: z.number().int().min(1).max(500),
  nightlyRatePaise: z.number().int().min(0).max(2_000_000_000).nullable().optional(),
  ownerName: z.string().trim().min(2).max(100),
  ownerPhone: phone,
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const ownerEnquiryQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  status: z.nativeEnum(OwnerEnquiryStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(25),
});

export const ownerEnquiryUpdateSchema = z.object({
  status: z.nativeEnum(OwnerEnquiryStatus).optional(),
  assignedToId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  expectedUpdatedAt: z.string().datetime().optional(),
}).refine((input) => input.status !== undefined || input.assignedToId !== undefined, {
  message: "Status or assignee is required",
});

export type OwnerEnquirySubmission = z.infer<typeof ownerEnquirySubmissionSchema>;
