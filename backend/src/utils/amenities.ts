import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/error.js";

export async function assertActiveAmenities(amenityIds: string[]) {
  if (amenityIds.length === 0) return;

  const found = await prisma.amenity.findMany({
    where: {
      id: { in: amenityIds },
      isActive: true,
    },
    select: { id: true },
  });

  const foundSet = new Set(found.map((item) => item.id));
  const missing = amenityIds.filter((id) => !foundSet.has(id));
  if (missing.length > 0) {
    throw new HttpError(400, "INVALID_AMENITIES", "One or more amenities are invalid or inactive", {
      invalidAmenityIds: missing,
    });
  }
}
