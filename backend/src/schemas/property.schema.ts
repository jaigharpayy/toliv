import crypto from "node:crypto";
import { GenderPolicy, PropertyStatus, RoomOption } from "@prisma/client";
import { z } from "zod";
import { objectIdSchema, slugRegex } from "../utils/slug.js";

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
// Inline photos live inside the property document (16 MB MongoDB limit, 16 MB API body
// limit); base64 adds a third, so 8 MB of images stays well inside both.
export const MAX_TOTAL_PHOTO_BYTES = 8 * 1024 * 1024;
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

// Self-hosted path only (e.g. /images/properties/x.jpg); outbound URLs are rejected.
const PHOTO_PATH_REGEX = /^\/images\/[A-Za-z0-9/_.-]+\.(jpe?g|png|webp)$/;

export const propertyPhotoInputSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    url: z
      .string()
      .trim()
      .regex(PHOTO_PATH_REGEX, "Photo URL must be a self-hosted /images/... path")
      .refine((value) => !value.includes(".."), "Photo URL must not contain ..")
      .optional(),
    data: z
      .string()
      .regex(DATA_URL_REGEX, "Photos must be PNG, JPEG, or WebP base64 data URLs")
      .refine((value) => {
        const match = DATA_URL_REGEX.exec(value);
        const b64 = match?.[2] ?? "";
        return base64ByteLength(b64) <= MAX_PHOTO_BYTES;
      }, "Each photo must be 2 MB or smaller")
      .optional(),
    alt: z
      .string({ required_error: "Photo alt text is required" })
      .trim()
      .min(1, "Photo alt text is required")
      .max(200, "Photo alt text must be at most 200 characters"),
    order: z.number().int().min(0).max(100).optional(),
  })
  .refine((photo) => Boolean(photo.data) !== Boolean(photo.url), {
    message: "Provide exactly one of photo data or a self-hosted photo URL",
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
  photos: z
    .array(propertyPhotoInputSchema)
    .max(10, "At most 10 photos allowed")
    .refine(
      (photos) =>
        photos.reduce(
          (sum, p) => sum + (p.data ? base64ByteLength(p.data.split(",")[1] ?? "") : 0),
          0,
        ) <= MAX_TOTAL_PHOTO_BYTES,
      "Uploaded photos may total at most 8 MB per property",
    )
    .default([]),
  amenityIds: z
    .array(objectIdSchema)
    .max(30, "At most 30 amenities allowed")
    .transform((ids) => Array.from(new Set(ids)))
    .default([]),
  status: propertyStatusSchema.default(PropertyStatus.DRAFT),
  ownerId: objectIdSchema.nullable().optional(),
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

export const publicPropertySearchSchema = z
  .object({
    zone: z.string().trim().min(1).max(50).optional(),
    locality: z.string().trim().min(1).max(80).optional(),
    q: z.string().trim().min(1).max(100).optional(),
    checkIn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    checkOut: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    guests: z.coerce.number().int().min(1).max(12).default(1),
    roomOption: roomOptionSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (Boolean(value.checkIn) !== Boolean(value.checkOut))
      ctx.addIssue({
        code: "custom",
        path: ["checkOut"],
        message: "Provide both check-in and check-out dates",
      });
    if (value.checkIn && value.checkOut) {
      const from = parseDate(value.checkIn);
      const to = parseDate(value.checkOut);
      if (!from || !to || to <= from)
        ctx.addIssue({
          code: "custom",
          path: ["checkOut"],
          message: "Check-out must be after check-in",
        });
      else if (
        Math.round((to.getTime() - from.getTime()) / 86400000) < 5 ||
        Math.round((to.getTime() - from.getTime()) / 86400000) > 28
      )
        ctx.addIssue({
          code: "custom",
          path: ["checkOut"],
          message: "Stay duration must be between 5 and 28 nights",
        });
    }
  });

function parseDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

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
): Array<{ id: string; data: string; url: string | null; alt: string; order: number }> {
  return photos.map((photo, index) => ({
    id: photo.id ?? crypto.randomUUID(),
    data: photo.data ?? "",
    url: photo.url ?? null,
    alt: photo.alt,
    order: photo.order ?? index,
  }));
}

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type UpdatePropertyInput = z.infer<typeof updatePropertySchema>;
