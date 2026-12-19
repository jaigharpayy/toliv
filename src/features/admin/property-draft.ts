// Property form model: draft shape, conversion, validation and API payload.
import {
  type AdminProperty,
  type GenderPolicy,
  type PropertyPhoto,
  type PropertyStatus,
  type PropertyUpsertInput,
  type RoomOption,
} from "./properties-api";

export interface PropertyDraft {
  id?: string;
  slug: string;
  /** True once an admin edits the slug; new-property slugs follow the name until then. */
  slugTouched: boolean;
  name: string;
  locality: string;
  zone: string;
  address: string;
  landmark: string;
  description: string;
  genderPolicy: GenderPolicy;
  roomOptions: RoomOption[];
  highlights: string[];
  houseRules: string[];
  checkInOutPolicy: string[];
  depositTerms: string[];
  cancellationTerms: string[];
  monthlyTier: string;
  monthlyMin: string;
  monthlyMax: string;
  photos: PropertyPhoto[];
  amenityIds: string[];
  status: PropertyStatus;
  statusReason: string;
  ownerId: string;
  actualMonthlyMinPaise?: number | null | undefined;
  actualMonthlyMaxPaise?: number | null | undefined;
}

export const PHOTO_LIMITS = {
  count: 10,
  eachBytes: 2 * 1024 * 1024,
  // Matches the backend: inline photos are stored in the property document.
  totalBytes: 8 * 1024 * 1024,
} as const;

export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function emptyDraft(): PropertyDraft {
  return {
    slug: "",
    slugTouched: false,
    name: "",
    locality: "",
    zone: "",
    address: "",
    landmark: "",
    description: "",
    genderPolicy: "COED",
    roomOptions: [],
    highlights: [],
    houseRules: [],
    checkInOutPolicy: [],
    depositTerms: [],
    cancellationTerms: [],
    monthlyTier: "",
    monthlyMin: "",
    monthlyMax: "",
    photos: [],
    amenityIds: [],
    status: "DRAFT",
    statusReason: "",
    ownerId: "",
  };
}

export function toDraft(p: AdminProperty): PropertyDraft {
  // A list row has no photos; saving a draft built from it would erase the real ones.
  if (p.photosOmitted)
    throw new Error("Load the full property (getAdminProperty) before editing it.");
  return {
    id: p.id,
    slug: p.slug,
    slugTouched: true,
    name: p.name,
    locality: p.locality,
    zone: p.zone,
    address: p.address ?? "",
    landmark: p.landmark ?? "",
    description: p.description ?? "",
    genderPolicy: p.genderPolicy,
    roomOptions: [...p.roomOptions],
    highlights: [...p.highlights],
    houseRules: [...p.houseRules],
    checkInOutPolicy: [...p.checkInOutPolicy],
    depositTerms: [...p.depositTerms],
    cancellationTerms: [...p.cancellationTerms],
    monthlyTier: p.monthlyTier ?? "",
    monthlyMin: p.monthlyMin === null ? "" : String(p.monthlyMin),
    monthlyMax: p.monthlyMax === null ? "" : String(p.monthlyMax),
    photos: p.photos.map((photo) => ({ ...photo })),
    amenityIds: p.amenities.map((a) => a.id),
    status: p.status,
    statusReason: p.statusReason ?? "",
    ownerId: p.ownerId ?? "",
    actualMonthlyMinPaise: p.actualMonthlyMinPaise,
    actualMonthlyMaxPaise: p.actualMonthlyMaxPaise,
  };
}

export type FormTab = "basic" | "rooms" | "pricing" | "policies" | "photos";
export const FORM_TABS: { id: FormTab; label: string }[] = [
  { id: "basic", label: "Basic Details" },
  { id: "rooms", label: "Rooms & Amenities" },
  { id: "pricing", label: "Pricing" },
  { id: "policies", label: "Policies" },
  { id: "photos", label: "Photos" },
];

export const statusNeedsReason = (status: PropertyStatus) =>
  status === "REJECTED" || status === "DISABLED";

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : NaN;
}

export function inlinePhotoBytes(photos: PropertyPhoto[]) {
  // Decoded size of base64 data URLs; self-hosted path photos cost nothing.
  return photos.reduce((sum, p) => {
    const b64 = p.data.split(",")[1] ?? "";
    return (
      sum + Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0)
    );
  }, 0);
}

/** Every validation problem, tagged with the tab that holds the field. */
export function validateDraft(
  draft: PropertyDraft,
): { tab: FormTab; field: string; message: string }[] {
  const errors: { tab: FormTab; field: string; message: string }[] = [];
  const add = (tab: FormTab, field: string, message: string) =>
    errors.push({ tab, field, message });
  if (draft.name.trim().length < 2)
    add("basic", "name", "Property name needs at least 2 characters.");
  if (draft.locality.trim().length < 2)
    add("basic", "locality", "Locality needs at least 2 characters.");
  else if (draft.locality.trim().length > 80)
    add("basic", "locality", "Locality can be at most 80 characters.");
  if (draft.zone.trim().length < 2) add("basic", "zone", "Zone needs at least 2 characters.");
  else if (draft.zone.trim().length > 50)
    add("basic", "zone", "Zone can be at most 50 characters.");
  const slug = draft.slug.trim();
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    add("basic", "slug", "Slug may contain only lowercase letters, numbers and single hyphens.");
  if (statusNeedsReason(draft.status) && !draft.statusReason.trim())
    add("basic", "statusReason", `Give a reason for setting the status to ${draft.status}.`);
  if (draft.roomOptions.length === 0)
    add("rooms", "roomOptions", "Select at least one accommodation type.");
  const min = parseOptionalInt(draft.monthlyMin);
  const max = parseOptionalInt(draft.monthlyMax);
  if (Number.isNaN(min) || Number.isNaN(max))
    add("pricing", "monthly", "Monthly amounts must be whole rupees of 0 or more.");
  else if (min !== null && max !== null && min > max)
    add("pricing", "monthly", "Monthly minimum cannot exceed the maximum.");
  if (draft.photos.some((photo) => !photo.alt.trim()))
    add("photos", "alt", "Every photo needs a description.");
  if (inlinePhotoBytes(draft.photos) > PHOTO_LIMITS.totalBytes)
    add("photos", "size", "Uploaded photos may total at most 8 MB.");
  return errors;
}

export function buildPayload(draft: PropertyDraft, includeOwner: boolean): PropertyUpsertInput {
  const first = validateDraft(draft)[0];
  if (first) throw new Error(first.message);
  const slug = draft.slug.trim().toLowerCase();
  return {
    ...(slug ? { slug } : {}),
    name: draft.name.trim(),
    locality: draft.locality.replace(/\s+/g, " ").trim(),
    zone: draft.zone.replace(/\s+/g, " ").trim(),
    address: draft.address.trim() || null,
    landmark: draft.landmark.trim() || null,
    description: draft.description.trim() || null,
    genderPolicy: draft.genderPolicy,
    roomOptions: draft.roomOptions,
    highlights: draft.highlights,
    houseRules: draft.houseRules,
    checkInOutPolicy: draft.checkInOutPolicy,
    depositTerms: draft.depositTerms,
    cancellationTerms: draft.cancellationTerms,
    monthlyTier: draft.monthlyTier.trim() || null,
    monthlyMin: parseOptionalInt(draft.monthlyMin),
    monthlyMax: parseOptionalInt(draft.monthlyMax),
    photos: draft.photos.map((photo, index) => ({
      id: photo.id,
      ...(photo.url ? { url: photo.url } : { data: photo.data }),
      alt: photo.alt.trim(),
      order: index,
    })),
    amenityIds: draft.amenityIds,
    status: draft.status,
    // An optional note (e.g. an import review flag) is kept unless cleared.
    statusReason: draft.statusReason.trim() || null,
    // Only an admin may assign owners; the API rejects ownerId from anyone else.
    ...(includeOwner ? { ownerId: draft.ownerId || null } : {}),
  };
}

export interface OwnerOption {
  id: string;
  name: string | null;
  email: string;
}
