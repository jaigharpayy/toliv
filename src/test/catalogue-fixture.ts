// Test catalogue built from the same seed file the backend imports into the dev database, so
// frontend tests exercise exactly the records the public API serves after seeding.
import seed from "../../backend/prisma/seed-data/catalogue.json";
import { primeCatalogue, propertyToStay, type PublicProperty } from "@/features/explore/catalogue";
import type { RoomOption } from "@/features/admin/properties-api";
import type { Stay } from "@/features/explore/inventory";

const ZONES: Record<string, string> = {
  Bellandur: "East",
  Whitefield: "East",
  Koramangala: "South",
};

export const fixtureProperties: PublicProperty[] = seed.map((record, index) => ({
  id: `6754000000000000000001${String(index).padStart(2, "0")}`,
  slug: record.slug,
  name: record.name,
  locality: record.locality,
  zone: ZONES[record.locality] ?? record.locality,
  description: null,
  roomOptions: record.roomOptions as RoomOption[],
  highlights: record.highlights,
  monthlyTier: record.monthlyTier,
  monthlyMin: record.monthlyMin,
  monthlyMax: record.monthlyMax,
  // Photos are stored inline in MongoDB; a tiny per-file data URL stands in for the real bytes.
  photos: record.photos.map((photo) => ({
    id: `${record.slug}-${photo.order}`,
    data: `data:image/jpeg;base64,${btoa(photo.file)}`,
    url: null,
    alt: photo.alt,
    order: photo.order,
  })),
  updatedAt: "2026-12-05T00:00:00.000Z",
}));

export const fixtureStays: Stay[] = fixtureProperties.map(propertyToStay);

export function primeFixtureCatalogue() {
  primeCatalogue(fixtureStays);
}
