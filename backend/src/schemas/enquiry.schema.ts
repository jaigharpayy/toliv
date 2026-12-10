import {
  BudgetBasis,
  ConsentStatus,
  EnquiryChannel,
  EnquiryStage,
  GuestSegment,
} from "@prisma/client";
import { z } from "zod";
import { nightsBetween } from "../utils/dates.js";
import { objectIdSchema } from "../utils/slug.js";
import { genderPolicySchema, roomOptionSchema } from "./property.schema.js";
import { isoDateSchema } from "./unit.schema.js";

const PHONE_REGEX = /^\+?[0-9][0-9\s()-]{6,18}[0-9]$/;

export const budgetBasisSchema = z.nativeEnum(BudgetBasis);
export const guestSegmentSchema = z.nativeEnum(GuestSegment);
export const enquiryChannelSchema = z.nativeEnum(EnquiryChannel);
export const enquiryStageSchema = z.nativeEnum(EnquiryStage);
export const consentStatusSchema = z.nativeEnum(ConsentStatus);

const baseEnquiryFields = {
  guestName: z
    .string({ required_error: "Guest name is required" })
    .trim()
    .min(2, "Guest name must be at least 2 characters")
    .max(100, "Guest name must be at most 100 characters"),
  guestPhone: z
    .string({ required_error: "Guest phone is required" })
    .trim()
    .regex(PHONE_REGEX, "Enter a valid phone number (7–20 digits)"),
  guestEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address")
    .max(255)
    .nullable()
    .optional(),
  propertyId: objectIdSchema.nullable().optional(),
  preferredArea: z.string().trim().min(2).max(80).nullable().optional(),
  roomOption: roomOptionSchema.nullable().optional(),
  checkIn: isoDateSchema.nullable().optional(),
  checkOut: isoDateSchema.nullable().optional(),
  guests: z.number().int().min(1, "At least 1 guest").max(12, "At most 12 guests").default(1),
  budgetTotal: z.number().int().min(0, "Budget cannot be negative").nullable().optional(),
  dailyBudget: z
    .number()
    .int()
    .min(100, "Daily budget must be at least ₹100")
    .nullable()
    .optional(),
  budgetBasis: budgetBasisSchema.nullable().optional(),
  genderPreference: genderPolicySchema.nullable().optional(),
  segment: guestSegmentSchema.nullable().optional(),
  amenityIds: z
    .array(objectIdSchema)
    .max(30, "At most 30 amenities allowed")
    .transform((ids) => Array.from(new Set(ids)))
    .default([]),
  purpose: z.string().trim().min(1).max(200).nullable().optional(),
  notes: z.string().trim().min(1).max(2000).nullable().optional(),
  channel: enquiryChannelSchema.default(EnquiryChannel.WHATSAPP_MANUAL),
  stage: enquiryStageSchema.default(EnquiryStage.NEW),
  consent: consentStatusSchema.default(ConsentStatus.UNKNOWN),
  statusReason: z.string().trim().min(1).max(500).nullable().optional(),
  assignedToId: objectIdSchema.nullable().optional(),
  followUpAt: isoDateSchema.nullable().optional(),
  followUpNote: z.string().trim().min(1).max(500).nullable().optional(),
};

/**
 * Phase 2 lifecycle. QUOTE, CONFIRMED, CHECKED_IN and CHECKED_OUT belong to bookings
 * (Phase 3) and cannot be entered here; records already in them stay readable.
 */
export const ENQUIRY_TRANSITIONS: Record<EnquiryStage, readonly EnquiryStage[]> = {
  NEW: [EnquiryStage.QUALIFIED, EnquiryStage.FOLLOW_UP, EnquiryStage.LOST],
  QUALIFIED: [EnquiryStage.FOLLOW_UP, EnquiryStage.LOST],
  FOLLOW_UP: [EnquiryStage.QUALIFIED, EnquiryStage.LOST],
  LOST: [EnquiryStage.NEW],
  QUOTE: [],
  CONFIRMED: [],
  CHECKED_IN: [],
  CHECKED_OUT: [],
};

export function canTransition(from: EnquiryStage, to: EnquiryStage) {
  return from === to || ENQUIRY_TRANSITIONS[from].includes(to);
}

const CREATE_STAGES = [EnquiryStage.NEW, EnquiryStage.QUALIFIED, EnquiryStage.FOLLOW_UP] as const;

export function validateEnquiryInvariants(
  data: {
    checkIn?: string | null | undefined;
    checkOut?: string | null | undefined;
    propertyId?: string | null | undefined;
    stage?: EnquiryStage | undefined;
    consent?: ConsentStatus | undefined;
    statusReason?: string | null | undefined;
    followUpAt?: string | null | undefined;
  },
  ctx: z.RefinementCtx,
) {
  const hasIn = Boolean(data.checkIn);
  const hasOut = Boolean(data.checkOut);
  if (hasIn !== hasOut) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [hasIn ? "checkOut" : "checkIn"],
      message: "Provide both check-in and check-out dates",
    });
  } else if (data.checkIn && data.checkOut) {
    const nights = nightsBetween(data.checkIn, data.checkOut);
    if (nights < 5 || nights > 28) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checkOut"],
        message: "Stay duration must be between 5 and 28 nights",
      });
    }
  }

  if (data.stage === EnquiryStage.FOLLOW_UP && !data.followUpAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["followUpAt"],
      message: "Set a follow-up date when moving an enquiry to FOLLOW_UP",
    });
  }

  if (data.stage === EnquiryStage.LOST && (!data.statusReason || !data.statusReason.trim())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["statusReason"],
      message: "Provide a reason when marking an enquiry as LOST",
    });
  }

  if (data.stage && data.stage !== EnquiryStage.NEW && data.stage !== EnquiryStage.LOST) {
    if (data.consent !== ConsentStatus.RECORDED) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["consent"],
        message: "Record guest consent before qualifying an enquiry",
      });
    }
    if (!data.propertyId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["propertyId"],
        message: "Select a property before qualifying an enquiry",
      });
    }
    if (!data.checkIn || !data.checkOut) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checkIn"],
        message: "Set valid check-in and check-out dates (5–28 nights) before qualifying",
      });
    }
  }
}

export const createEnquirySchema = z
  .object({
    ...baseEnquiryFields,
    stage: z
      .enum(CREATE_STAGES, {
        errorMap: () => ({ message: "New enquiries start as NEW, QUALIFIED or FOLLOW_UP" }),
      })
      .default(EnquiryStage.NEW),
  })
  .superRefine((data, ctx) => validateEnquiryInvariants(data, ctx));

export const updateEnquirySchema = z
  .object(baseEnquiryFields)
  .partial()
  .extend({ expectedUpdatedAt: z.string().datetime().optional() })
  .refine((data) => Object.keys(data).some((key) => key !== "expectedUpdatedAt"), {
    message: "Provide at least one field to update",
  });

export const archiveEnquirySchema = z.object({
  archived: z.boolean(),
});

export const enquiryQuerySchema = z.object({
  stage: enquiryStageSchema.optional(),
  channel: enquiryChannelSchema.optional(),
  propertyId: objectIdSchema.optional(),
  assignedToId: z.union([objectIdSchema, z.literal("unassigned")]).optional(),
  customerId: objectIdSchema.optional(),
  followUpDue: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  q: z.string().trim().min(1).max(100).optional(),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

/** Public stay request from the customer site. Consent is required; stage is always NEW. */
export const publicEnquirySchema = z
  .object({
    submissionKey: z
      .string({ required_error: "Submission key is required" })
      .trim()
      .regex(/^[A-Za-z0-9-]{16,64}$/, "Invalid submission key"),
    guestName: baseEnquiryFields.guestName,
    guestPhone: baseEnquiryFields.guestPhone,
    guestEmail: baseEnquiryFields.guestEmail,
    propertyId: baseEnquiryFields.propertyId,
    preferredArea: baseEnquiryFields.preferredArea,
    roomOption: baseEnquiryFields.roomOption,
    checkIn: baseEnquiryFields.checkIn,
    checkOut: baseEnquiryFields.checkOut,
    guests: baseEnquiryFields.guests,
    budgetTotal: baseEnquiryFields.budgetTotal,
    dailyBudget: baseEnquiryFields.dailyBudget,
    budgetBasis: baseEnquiryFields.budgetBasis,
    genderPreference: baseEnquiryFields.genderPreference,
    segment: baseEnquiryFields.segment,
    amenityIds: baseEnquiryFields.amenityIds,
    purpose: baseEnquiryFields.purpose,
    notes: z.string().trim().min(1).max(1000).nullable().optional(),
    channel: z.enum([EnquiryChannel.STAY_REQUEST, EnquiryChannel.WEBSITE]),
    consent: z.literal(true, {
      errorMap: () => ({ message: "Consent is required to submit a request" }),
    }),
  })
  .superRefine((data, ctx) => {
    validateEnquiryInvariants({ checkIn: data.checkIn, checkOut: data.checkOut }, ctx);
    if (data.checkIn && data.checkIn < new Date().toISOString().slice(0, 10)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checkIn"],
        message: "Check-in cannot be in the past",
      });
    }
  });

export type PublicEnquiryInput = z.infer<typeof publicEnquirySchema>;
export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;
export type UpdateEnquiryInput = z.infer<typeof updateEnquirySchema>;
