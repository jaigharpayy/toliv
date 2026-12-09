import { z } from "zod";

export const createAmenitySchema = z.object({
  name: z
    .string({ required_error: "Amenity name is required" })
    .trim()
    .min(2, "Amenity name must be at least 2 characters")
    .max(60, "Amenity name must be at most 60 characters"),
  isActive: z.boolean().default(true),
});

export const updateAmenitySchema = createAmenitySchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export type CreateAmenityInput = z.infer<typeof createAmenitySchema>;
export type UpdateAmenityInput = z.infer<typeof updateAmenitySchema>;
