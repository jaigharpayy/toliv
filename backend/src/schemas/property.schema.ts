import crypto from "node:crypto";
import { GenderPolicy, PropertyStatus, RoomOption } from "@prisma/client";
import { z } from "zod";
import { objectIdSchema, slugRegex } from "../utils/slug.js";

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const DATA_URL_REGEX = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

function base64ByteLength(base64Payload: string): number {
  const padding = base64Payload.endsWith("==") ? 2 : base64Payload.endsWith("=") ? 1 : 0;
  return Math.floor((base64Payload.length * 3) / 4) - padding;
}

function trimmedStringArray(minLen: number, maxLen: number, maxItems: number, label: string) {
  return z
    .array(
      z
        .string()
        .trim()
        .min(minLen, `${label} items must be at least ${minLen} characters`)
        .max(maxLen, `${label} items must be at most ${maxLen} characters`),
    )
    .max(maxItems, `${label} may have at most ${maxItems} items`);
}

export const propertyStatusSchema = z.nativeEnum(PropertyStatus);
export const genderPolicySchema = z.nativeEnum(GenderPolicy);
export const roomOptionSchema = z.nativeEnum(RoomOption);

export const propertyPhotoInputSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  data: z
    .string()
    .regex(DATA_URL_REGEX, "Photos must be PNG, JPEG, or WebP base64 data URLs")
    .refine((value) => {
      const match = DATA_URL_REGEX.exec(value);
      const b64 = match?.[2] ?? "";
      return base64ByteLength(b64) <= MAX_PHOTO_BYTES;
    }, "Each photo must be 2 MB or smaller"),
  alt: z
    .string({ required_error: "Photo alt text is required" })
    .trim()
    .min(1, "Photo alt text is required")
    .max(200, "Photo alt text must be at most 200 characters"),
  order: z.number().int().min(0).max(100).optional(),
});

const basePropertyFields = {
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug must be at least 2 characters")
    .max(80, "Slug must be at most 80 characters")
    .regex(slugRegex, "Slug may contain only lowercase letters, numbers, and hyphens")
    .optional(),
  name: z
    .string({ required_error: "Property name is required" })
    .trim()
    .min(2, "Property name must be at least 2 characters")
    .max(120, "Property name must be at most 120 characters"),
  locality: z
    .string({ required_error: "Locality is required" })
    .trim()
    .min(2, "Locality must be at least 2 characters")
    .max(80, "Locality must be at most 80 characters"),
  zone: z
    .string({ required_error: "Zone is required" })
    .trim()
    .min(2, "Zone must be at least 2 characters")
    .max(50, "Zone must be at most 50 characters"),
  address: z.string().trim().min(1).max(300).nullable().optional(),
  landmark: z.string().trim().min(1).max(150).nullable().optional(),
  description: z.string().trim().min(1).max(2000).nullable().optional(),
  genderPolicy: genderPolicySchema.default(GenderPolicy.COED),
  roomOptions: z
    .array(roomOptionSchema)
    .min(1, "Select at least one room option")
    .max(8)
    .refine((items) => new Set(items).size === items.length, {
      message: "Room options cannot contain duplicates",
    }),
  highlights: trimmedStringArray(2, 80, 10, "Highlights").default([]),
  houseRules: trimmedStringArray(2, 300, 30, "House rules").default([]),
  checkInOutPolicy: trimmedStringArray(2, 300, 20, "Check-in/out policy").default([]),
  depositTerms: trimmedStringArray(2, 500, 20, "Deposit terms").default([]),
  cancellationTerms: trimmedStringArray(2, 500, 20, "Cancellation terms").default([]),
  monthlyTier: z.string().trim().min(1).max(40).nullable().optional(),
  monthlyMin: z.number().int().min(0).nullable().optional(),
  monthlyMax: z.number().int().min(0).nullable().optional(),
  photos: z.array(propertyPhotoInputSchema).max(10, "At most 10 photos allowed").default([]),
  amenityIds: z
    .array(objectIdSchema)
    .max(30, "At most 30 amenities allowed")
    .transform((ids) => Array.from(new Set(ids)))
    .default([]),
  status: propertyStatusSchema.default(PropertyStatus.DRAFT),
  statusReason: z.string().trim().min(1).max(500).nullable().optional(),
};

export function validatePropertyInvariants(
  data: {
    monthlyMin?: number | null | undefined;
    monthlyMax?: number | null | undefined;
    status?: PropertyStatus | undefined;
    statusReason?: string | null | undefined;
  },
  ctx: z.RefinementCtx,
) {
  if (
    data.monthlyMin !== undefined &&
    data.monthlyMin !== null &&
    data.monthlyMax !== undefined &&
    data.monthlyMax !== null &&
    data.monthlyMin > data.monthlyMax
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["monthlyMin"],
      message: "monthlyMin cannot exceed monthlyMax",
    });
  }

  if (
    (data.status === PropertyStatus.REJECTED || data.status === PropertyStatus.DISABLED) &&
    (!data.statusReason || !data.statusReason.trim())
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["statusReason"],
      message: `statusReason is required when status is ${data.status}`,
    });
  }
}

export const createPropertySchema = z
  .object(basePropertyFields)
  .superRefine((data, ctx) => validatePropertyInvariants(data, ctx));

export const updatePropertySchema = z
  .object(basePropertyFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const archivePropertySchema = z.object({
  archived: z.boolean(),
});

export const publicPropertyQuerySchema = z.object({
  locality: z.string().trim().min(1).max(80).optional(),
  roomOption: roomOptionSchema.optional(),
  genderPolicy: genderPolicySchema.optional(),
  amenity: z.string().trim().min(1).max(60).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

export const adminPropertyQuerySchema = publicPropertyQuerySchema.extend({
  zone: z.string().trim().min(1).max(50).optional(),
  status: propertyStatusSchema.optional(),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export function normalizePhotos(
  photos: Array<z.infer<typeof propertyPhotoInputSchema>>,
): Array<{ id: string; data: string; alt: string; order: number }> {
  return photos.map((photo, index) => ({
    id: photo.id ?? crypto.randomUUID(),
    data: photo.data,
    alt: photo.alt,
    order: photo.order ?? index,
  }));
}

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type UpdatePropertyInput = z.infer<typeof updatePropertySchema>;
