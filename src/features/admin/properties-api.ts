import { apiJson } from "./auth-api";

export const PROPERTY_STATUSES = ["DRAFT", "REVIEW", "PUBLISHED", "REJECTED", "DISABLED"] as const;
export type PropertyStatus = (typeof PROPERTY_STATUSES)[number];

export const GENDER_POLICIES = ["COED", "WOMEN_ONLY", "MEN_ONLY"] as const;
export type GenderPolicy = (typeof GENDER_POLICIES)[number];

export const ROOM_OPTIONS = [
  "PRIVATE",
  "SHARED",
  "PG",
  "STUDIO",
  "ONE_BHK",
  "TWO_BHK",
  "THREE_BHK",
  "SERVICED_APARTMENT",
] as const;
export type RoomOption = (typeof ROOM_OPTIONS)[number];

export const ROOM_OPTION_LABELS: Record<RoomOption, string> = {
  PRIVATE: "Private",
  SHARED: "Shared",
  PG: "PG",
  STUDIO: "Studio",
  ONE_BHK: "1 BHK",
  TWO_BHK: "2 BHK",
  THREE_BHK: "3 BHK",
  SERVICED_APARTMENT: "Serviced apartment",
};

export const GENDER_POLICY_LABELS: Record<GenderPolicy, string> = {
  COED: "Co-ed / Co-living",
  WOMEN_ONLY: "Women only",
  MEN_ONLY: "Men only",
};

export interface AdminAmenity {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export async function listPropertyOwners(q = "") {
  const suffix = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
  return (
    await apiJson<{ owners: Array<{ id: string; name: string | null; email: string }> }>(
      `/api/admin/properties/owner-options${suffix}`,
    )
  ).owners;
}

/** Inline base64 data or a self-hosted /images/... pointer (exactly one is set). */
export interface PropertyPhoto {
  id: string;
  data: string;
  url?: string | null;
  alt: string;
  order: number;
}

export function photoSrc(photo: { data: string; url?: string | null }) {
  return photo.url || photo.data;
}

export interface PropertyAmenityRef {
  id: string;
  name: string;
  isActive?: boolean;
}

export interface AdminProperty {
  id: string;
  slug: string;
  name: string;
  locality: string;
  zone: string;
  address: string | null;
  landmark: string | null;
  description: string | null;
  genderPolicy: GenderPolicy;
  roomOptions: RoomOption[];
  highlights: string[];
  houseRules: string[];
  checkInOutPolicy: string[];
  depositTerms: string[];
  cancellationTerms: string[];
  monthlyTier: string | null;
  monthlyMin: number | null;
  monthlyMax: number | null;
  photos: PropertyPhoto[];
  amenities: PropertyAmenityRef[];
  status: PropertyStatus;
  ownerId?: string | null;
  statusReason: string | null;
  archived: boolean;
  createdById: string;
  updatedById: string | null;
  createdAt: string;
  updatedAt: string;
  actualMonthlyMinPaise?: number | null;
  actualMonthlyMaxPaise?: number | null;
  /** List rows only: the cover thumbnail, sent instead of the full photos. */
  thumbnail?: PropertyPhoto | null;
  /** List rows only: `photos` is empty here; load getAdminProperty(id) for the real photos. */
  photosOmitted?: boolean;
}

export interface AdminPropertyFilters {
  q?: string;
  status?: PropertyStatus | "";
  zone?: string;
  locality?: string;
  includeArchived?: boolean;
}

export interface PropertyUpsertInput {
  slug?: string;
  name: string;
  locality: string;
  zone: string;
  address: string | null;
  landmark: string | null;
  description: string | null;
  genderPolicy: GenderPolicy;
  roomOptions: RoomOption[];
  highlights: string[];
  houseRules: string[];
  checkInOutPolicy: string[];
  depositTerms: string[];
  cancellationTerms: string[];
  monthlyTier: string | null;
  monthlyMin: number | null;
  monthlyMax: number | null;
  photos: Array<{ id?: string; data?: string; url?: string; alt: string; order?: number }>;
  amenityIds: string[];
  status: PropertyStatus;
  statusReason: string | null;
}

export async function listAdminAmenities(): Promise<AdminAmenity[]> {
  const data = await apiJson<{ amenities: AdminAmenity[] }>("/api/admin/amenities");
  return data.amenities;
}

export async function createAdminAmenity(input: {
  name: string;
  isActive?: boolean;
}): Promise<AdminAmenity> {
  const data = await apiJson<{ amenity: AdminAmenity }>("/api/admin/amenities", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.amenity;
}

export async function updateAdminAmenity(
  id: string,
  input: { name?: string; isActive?: boolean },
): Promise<AdminAmenity> {
  const data = await apiJson<{ amenity: AdminAmenity }>(`/api/admin/amenities/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return data.amenity;
}

export async function listAdminProperties(
  filters: AdminPropertyFilters = {},
): Promise<AdminProperty[]> {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.status) params.set("status", filters.status);
  if (filters.zone?.trim()) params.set("zone", filters.zone.trim());
  if (filters.locality?.trim()) params.set("locality", filters.locality.trim());
  if (filters.includeArchived) params.set("includeArchived", "true");

  const query = params.toString();
  const data = await apiJson<{ properties: AdminProperty[] }>(
    `/api/admin/properties${query ? `?${query}` : ""}`,
  );
  return data.properties;
}

/** One property with all its photos; required before viewing the gallery or editing. */
export async function getAdminProperty(id: string): Promise<AdminProperty> {
  const data = await apiJson<{ property: AdminProperty }>(
    `/api/admin/properties/${encodeURIComponent(id)}`,
  );
  return data.property;
}

export async function createAdminProperty(input: PropertyUpsertInput): Promise<AdminProperty> {
  const data = await apiJson<{ property: AdminProperty }>("/api/admin/properties", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.property;
}

export async function updateAdminProperty(
  id: string,
  input: Partial<PropertyUpsertInput>,
): Promise<AdminProperty> {
  const data = await apiJson<{ property: AdminProperty }>(`/api/admin/properties/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return data.property;
}

export async function archiveAdminProperty(id: string, archived: boolean): Promise<AdminProperty> {
  const data = await apiJson<{ property: AdminProperty }>(`/api/admin/properties/${id}/archive`, {
    method: "PATCH",
    body: JSON.stringify({ archived }),
  });
  return data.property;
}
