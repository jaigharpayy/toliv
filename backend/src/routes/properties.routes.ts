import { Prisma, PropertyStatus, Role } from "@prisma/client";
import {
  buildPropertyMetric,
  buildPropertyOverview,
  isPropertyMetric,
  loadPropertyOverview,
} from "../services/property-overview.js";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { hasPermission } from "../auth/permissions.js";
import { requireOperations } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  adminPropertyQuerySchema,
  archivePropertySchema,
  createPropertySchema,
  normalizePhotos,
  publicPropertyQuerySchema,
  publicPropertySearchSchema,
  updatePropertySchema,
  validatePropertyInvariants,
} from "../schemas/property.schema.js";
import { assertActiveAmenities } from "../utils/amenities.js";
import { loadInventory } from "../services/inventory.js";
import { nightsBetween } from "../utils/dates.js";
import { buildThumbnail, decodePhoto, optimizePhotos } from "../services/thumbnail.js";
import { objectIdSchema, toSlug } from "../utils/slug.js";

export const propertyInclude = {
  amenities: {
    select: {
      id: true,
      name: true,
      isActive: true,
    },
  },
  units: {
    where: { archived: false, isActive: true, monthlyRent: { gt: 0 }, dailyRate: { gt: 0 } },
    select: {
      name: true,
      roomOption: true,
      kind: true,
      capacity: true,
      monthlyRent: true,
      dailyRate: true,
    },
  },
} satisfies Prisma.PropertyInclude;

type PropertyWithAmenities = Prisma.PropertyGetPayload<{
  include: typeof propertyInclude;
}>;

export function formatProperty(row: PropertyWithAmenities, includeAdminFields: boolean) {
  const pricedUnits = row.units ?? [];
  const linkedAmenities = row.amenities
    .filter((item) => includeAdminFields || item.isActive)
    .map((item) => ({
      id: item.id,
      name: item.name,
      ...(includeAdminFields ? { isActive: item.isActive } : {}),
    }));

  const base = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    locality: row.locality,
    zone: row.zone,
    address: row.address,
    landmark: row.landmark,
    description: row.description,
    genderPolicy: row.genderPolicy,
    roomOptions: row.roomOptions,
    highlights: row.highlights,
    houseRules: row.houseRules,
    checkInOutPolicy: row.checkInOutPolicy,
    depositTerms: row.depositTerms,
    cancellationTerms: row.cancellationTerms,
    monthlyTier: row.monthlyTier,
    monthlyMin: row.monthlyMin,
    monthlyMax: row.monthlyMax,
    photos: [...row.photos].sort((a, b) => a.order - b.order),
    amenities: linkedAmenities,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };

  if (!includeAdminFields)
    return {
      ...base,
      roomPrices: pricedUnits.map((unit) => ({
        name: unit.name,
        roomOption: unit.roomOption,
        kind: unit.kind,
        capacity: unit.capacity,
        monthlyRentPaise: unit.monthlyRent,
        dailyRatePaise: unit.dailyRate,
      })),
    };

  return {
    ...base,
    actualMonthlyMinPaise: pricedUnits.length
      ? Math.min(...pricedUnits.map((unit) => unit.monthlyRent!))
      : null,
    actualMonthlyMaxPaise: pricedUnits.length
      ? Math.max(...pricedUnits.map((unit) => unit.monthlyRent!))
      : null,
    statusReason: row.statusReason,
    archived: row.archived,
    ownerId: row.ownerId ?? null,
    createdById: row.createdById,
    updatedById: row.updatedById,
  };
}

/**
 * Public list/search queries omit the full photos (inline base64, up to ~11 MB per property)
 * and send only the stored cover thumbnail; the gallery is served by GET /api/properties/:slug.
 */
export const listOmit = { photos: true } satisfies Prisma.PropertyOmit;
type ListRow = Omit<PropertyWithAmenities, "photos">;

export function formatListProperty(row: ListRow, inlineThumbnail = false) {
  const property = formatProperty({ ...row, photos: [] }, false);
  if (!row.thumbnail) return { ...property, photos: [] };
  // Owners see unpublished properties, which the public image endpoint does not serve.
  if (inlineThumbnail) return { ...property, photos: [row.thumbnail] };
  return {
    ...property,
    photos: [
      {
        ...row.thumbnail,
        data: "",
        url: row.thumbnail.data
          ? `/api/properties/${encodeURIComponent(row.slug)}/thumbnail?v=${photoVersion(row)}`
          : row.thumbnail.url,
      },
    ],
  };
}

/** Cache-busting token: photos only change on a property save, which bumps updatedAt. */
function photoVersion(row: { updatedAt: Date }) {
  return row.updatedAt.getTime().toString(36);
}

/**
 * Public detail responses point each inline photo at GET /api/properties/:slug/photos/:id
 * instead of embedding the base64, so the page data is small and images load (and cache)
 * individually. Self-hosted `url` pointers pass through unchanged.
 */
function formatPublicDetailProperty(row: PropertyWithAmenities) {
  const property = formatProperty(row, false);
  const version = photoVersion(row);
  return {
    ...property,
    photos: property.photos.map((photo) => ({
      ...photo,
      data: "",
      url: photo.data
        ? `/api/properties/${encodeURIComponent(row.slug)}/photos/${encodeURIComponent(photo.id)}?v=${version}`
        : photo.url,
    })),
  };
}

const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
const SHORT_CACHE = "public, max-age=300";

function sendPhoto(
  req: import("express").Request,
  res: import("express").Response,
  data: string | undefined,
) {
  const decoded = data ? decodePhoto(data) : null;
  if (!decoded) throw new HttpError(404, "NOT_FOUND", "Photo not found");
  // Versioned URLs never change content; unversioned ones revalidate after a few minutes.
  res.setHeader("Cache-Control", req.query["v"] ? IMMUTABLE_CACHE : SHORT_CACHE);
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.type(decoded.contentType).send(decoded.bytes);
}

const publishedBySlug = (slug: string) => ({
  slug: slug.trim().toLowerCase(),
  status: PropertyStatus.PUBLISHED,
  archived: false,
});

/**
 * Admin/staff list rows carry the thumbnail separately and an empty `photos` array, flagged
 * `photosOmitted`: an editor must load GET /api/admin/properties/:id before editing, so a list
 * row can never be saved back over the real photos.
 */
function formatAdminListProperty(row: ListRow) {
  return {
    ...formatProperty({ ...row, photos: [] }, true),
    thumbnail: row.thumbnail ?? null,
    photosOmitted: true as const,
  };
}

function buildPropertyWhere(
  filters: {
    locality?: string | undefined;
    roomOption?: Prisma.EnumRoomOptionNullableListFilter["has"] | undefined;
    genderPolicy?: Prisma.EnumGenderPolicyFilter["equals"] | undefined;
    amenity?: string | undefined;
    q?: string | undefined;
    zone?: string | undefined;
    status?: PropertyStatus | undefined;
    includeArchived?: boolean | undefined;
  },
  isAdmin: boolean,
): Prisma.PropertyWhereInput {
  const where: Prisma.PropertyWhereInput = isAdmin
    ? {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.includeArchived ? {} : { archived: false }),
      }
    : {
        status: PropertyStatus.PUBLISHED,
        archived: false,
      };

  if (filters.locality) {
    where.locality = { equals: filters.locality, mode: "insensitive" };
  }
  if (filters.zone) {
    where.zone = { equals: filters.zone, mode: "insensitive" };
  }
  if (filters.genderPolicy) {
    where.genderPolicy = filters.genderPolicy;
  }
  if (filters.roomOption) {
    where.roomOptions = { has: filters.roomOption };
  }
  if (filters.amenity) {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(filters.amenity);
    where.amenities = {
      some: isObjectId
        ? { id: filters.amenity, isActive: true }
        : { name: { equals: filters.amenity, mode: "insensitive" }, isActive: true },
    };
  }
  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q, mode: "insensitive" } },
      { locality: { contains: filters.q, mode: "insensitive" } },
      { landmark: { contains: filters.q, mode: "insensitive" } },
      { zone: { contains: filters.q, mode: "insensitive" } },
    ];
  }

  return where;
}

export const publicPropertiesRouter = Router();
export const adminPropertiesRouter = Router();

publicPropertiesRouter.get("/locations", async (_req, res) => {
  const rows = await prisma.property.findMany({
    where: { status: PropertyStatus.PUBLISHED, archived: false },
    select: { id: true, name: true, zone: true, locality: true },
    orderBy: { name: "asc" },
  });
  const unique = (values: string[]) =>
    [
      ...new Map(values.map((value) => [value.trim().toLocaleLowerCase(), value.trim()])).values(),
    ].sort((a, b) => a.localeCompare(b));
  res.json({
    zones: unique(rows.map((row) => row.zone)),
    localities: unique(rows.map((row) => row.locality)),
    properties: rows,
  });
});

publicPropertiesRouter.get("/search", async (req, res) => {
  const input = publicPropertySearchSchema.parse(req.query);
  const propertyRows = await prisma.property.findMany({
    where: buildPropertyWhere(
      { zone: input.zone, locality: input.locality, q: input.q, roomOption: input.roomOption },
      false,
    ),
    include: propertyInclude,
    omit: listOmit,
    orderBy: { name: "asc" },
  });
  if (!input.checkIn || !input.checkOut)
    return res.json({
      properties: propertyRows.map((row) => formatListProperty(row)),
      availabilityChecked: false,
    });
  const days = nightsBetween(input.checkIn, input.checkOut);
  const inventory = await loadInventory(
    { propertyId: { in: propertyRows.map((row) => row.id) } },
    input.checkIn,
    days,
  );
  const byProperty = new Map<string, typeof inventory.units>();
  for (const unit of inventory.units)
    byProperty.set(unit.propertyId, [...(byProperty.get(unit.propertyId) ?? []), unit]);
  const results = propertyRows.flatMap((row) => {
    const eligible = (byProperty.get(row.id) ?? []).filter(
      (unit) =>
        (!input.roomOption || unit.roomOption === input.roomOption) &&
        unit.calendar.every((cell) => cell.availableQuantity >= input.guests),
    );
    if (!eligible.length) return [];
    return [
      {
        ...formatListProperty(row),
        availabilityChecked: true,
        eligibleUnits: eligible.map((unit) => ({
          name: unit.name,
          roomOption: unit.roomOption,
          kind: unit.kind,
          capacity: unit.capacity,
          monthlyRentPaise: unit.monthlyRent,
          dailyRatePaise: unit.dailyRate,
        })),
      },
    ];
  });
  return res.json({
    properties: results,
    availabilityChecked: true,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    guests: input.guests,
  });
});

publicPropertiesRouter.get("/", async (req, res) => {
  const filters = publicPropertyQuerySchema.parse(req.query);
  const rows = await prisma.property.findMany({
    where: buildPropertyWhere(filters, false),
    include: propertyInclude,
    omit: listOmit,
    orderBy: { name: "asc" },
  });

  res.status(200).json({
    properties: rows.map((row) => formatListProperty(row)),
  });
});

publicPropertiesRouter.get("/:slug", async (req, res) => {
  const slug = String(req.params["slug"] ?? "")
    .trim()
    .toLowerCase();
  if (!slug) {
    throw new HttpError(404, "NOT_FOUND", "Property not found");
  }

  const row = await prisma.property.findFirst({
    where: {
      slug,
      status: PropertyStatus.PUBLISHED,
      archived: false,
    },
    include: propertyInclude,
    omit: listOmit,
  });

  if (!row) {
    throw new HttpError(404, "NOT_FOUND", "Property not found");
  }

  // Photo metadata only: projecting out `data` keeps megabytes of base64 off the wire from
  // the database. The bytes are served one photo at a time by /:slug/photos/:photoId.
  const docs = (await prisma.property.findRaw({
    filter: { _id: { $oid: row.id } },
    options: {
      projection: { "photos.id": 1, "photos.url": 1, "photos.alt": 1, "photos.order": 1 },
      limit: 1,
    },
  })) as unknown as Array<{
    photos?: Array<{ id: string; url?: string | null; alt: string; order: number }>;
  }>;
  const photos = (docs[0]?.photos ?? []).map((photo) => ({
    id: photo.id,
    // Inline photos carry no url; self-hosted pointers keep theirs.
    data: photo.url ? "" : "inline",
    url: photo.url ?? null,
    alt: photo.alt,
    order: photo.order,
  }));

  res.status(200).json({ property: formatPublicDetailProperty({ ...row, photos }) });
});

publicPropertiesRouter.get("/:slug/thumbnail", async (req, res) => {
  const row = await prisma.property.findFirst({
    where: publishedBySlug(String(req.params["slug"] ?? "")),
    select: { thumbnail: true },
  });
  sendPhoto(req, res, row?.thumbnail?.data);
});

publicPropertiesRouter.get("/:slug/photos/:photoId", async (req, res) => {
  const photoId = String(req.params["photoId"] ?? "");
  // Project only the requested array element so one image never loads the whole gallery.
  const docs = (await prisma.property.findRaw({
    filter: publishedBySlug(String(req.params["slug"] ?? "")),
    options: { projection: { photos: { $elemMatch: { id: photoId } } }, limit: 1 },
  })) as unknown as Array<{ photos?: Array<{ data?: string }> }>;
  sendPhoto(req, res, docs[0]?.photos?.[0]?.data);
});

adminPropertiesRouter.use(...requireOperations("properties"));

// Read-only operational overview (KPIs + per-property capacity) for the admin Properties page.
const overviewQuery = z.object({
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional(),
});

adminPropertiesRouter.get("/overview", async (_req, res) => {
  res.json(buildPropertyOverview(await loadPropertyOverview()));
});

adminPropertiesRouter.get("/overview/metrics/:metricId", async (req, res) => {
  const metricId = String(req.params["metricId"] ?? "");
  if (!isPropertyMetric(metricId))
    throw new HttpError(404, "UNKNOWN_METRIC", "Unknown property metric");
  const query = overviewQuery.parse(req.query);
  res.json(
    buildPropertyMetric(await loadPropertyOverview(), metricId, {
      ...(query.q ? { q: query.q } : {}),
      ...(query.page ? { page: query.page } : {}),
      ...(query.pageSize ? { pageSize: query.pageSize } : {}),
    }),
  );
});

adminPropertiesRouter.get("/owner-options", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const owners = await prisma.user.findMany({
    where: {
      role: Role.PROPERTY_OWNER,
      isActive: true,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
    take: 100,
  });
  res.status(200).json({ owners });
});

adminPropertiesRouter.get("/", async (req, res) => {
  const filters = adminPropertyQuerySchema.parse(req.query);
  const rows = await prisma.property.findMany({
    where: buildPropertyWhere(filters, true),
    include: propertyInclude,
    omit: listOmit,
    orderBy: { updatedAt: "desc" },
  });

  res.status(200).json({
    properties: rows.map(formatAdminListProperty),
  });
});

adminPropertiesRouter.get("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const row = await prisma.property.findUnique({
    where: { id },
    include: propertyInclude,
  });

  if (!row) {
    throw new HttpError(404, "NOT_FOUND", "Property not found");
  }

  res.status(200).json({ property: formatProperty(row, true) });
});

async function assertOwnerAssignment(
  user: { role: Role; permissions: readonly string[] },
  ownerId: string | null | undefined,
) {
  if (ownerId === undefined) return;
  if (!hasPermission(user, "properties.write")) {
    throw new HttpError(403, "FORBIDDEN", "You do not have permission to assign property owners");
  }
  if (ownerId === null) return;
  const owner = await prisma.user.findUnique({
    where: { id: ownerId },
    select: { role: true, isActive: true },
  });
  if (!owner || owner.role !== Role.PROPERTY_OWNER || !owner.isActive) {
    throw new HttpError(400, "INVALID_OWNER", "Select an active property owner account");
  }
}

adminPropertiesRouter.post("/", async (req, res) => {
  const input = createPropertySchema.parse(req.body);
  const slug = input.slug ?? toSlug(input.name);
  if (slug.length < 2) {
    throw new HttpError(400, "INVALID_SLUG", "Could not derive a valid slug from property name");
  }

  await assertActiveAmenities(input.amenityIds);
  await assertOwnerAssignment(req.authUser!, input.ownerId);

  const photos = await optimizePhotos(normalizePhotos(input.photos));
  const created = await prisma.property.create({
    data: {
      slug,
      name: input.name,
      locality: input.locality,
      zone: input.zone,
      address: input.address ?? null,
      landmark: input.landmark ?? null,
      description: input.description ?? null,
      genderPolicy: input.genderPolicy,
      roomOptions: input.roomOptions,
      highlights: input.highlights,
      houseRules: input.houseRules,
      checkInOutPolicy: input.checkInOutPolicy,
      depositTerms: input.depositTerms,
      cancellationTerms: input.cancellationTerms,
      monthlyTier: input.monthlyTier ?? null,
      monthlyMin: input.monthlyMin ?? null,
      monthlyMax: input.monthlyMax ?? null,
      photos,
      thumbnail: await buildThumbnail(photos),
      status: input.status,
      statusReason: input.statusReason ?? null,
      ownerId: input.ownerId ?? null,
      createdById: req.authUser!.id,
      ...(input.amenityIds.length > 0
        ? {
            amenities: {
              connect: input.amenityIds.map((id) => ({ id })),
            },
          }
        : {}),
    },
    include: propertyInclude,
  });

  res.status(201).json({ property: formatProperty(created, true) });
});

adminPropertiesRouter.patch("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const input = updatePropertySchema.parse(req.body);

  const existing = await prisma.property.findUnique({ where: { id } });
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Property not found");
  }
  await assertOwnerAssignment(req.authUser!, input.ownerId);

  const mergedValidation = z
    .object({
      monthlyMin: z.number().int().nullable(),
      monthlyMax: z.number().int().nullable(),
      status: z.nativeEnum(PropertyStatus),
      statusReason: z.string().nullable(),
    })
    .superRefine((data, ctx) => validatePropertyInvariants(data, ctx))
    .safeParse({
      monthlyMin: input.monthlyMin !== undefined ? input.monthlyMin : existing.monthlyMin,
      monthlyMax: input.monthlyMax !== undefined ? input.monthlyMax : existing.monthlyMax,
      status: input.status !== undefined ? input.status : existing.status,
      statusReason: input.statusReason !== undefined ? input.statusReason : existing.statusReason,
    });

  if (!mergedValidation.success) {
    throw mergedValidation.error;
  }

  if (input.amenityIds !== undefined) {
    await assertActiveAmenities(input.amenityIds);
  }

  // Saving photos (new, removed or reordered) always regenerates the cover thumbnail.
  const photos =
    input.photos !== undefined ? await optimizePhotos(normalizePhotos(input.photos)) : undefined;
  const updated = await prisma.property.update({
    where: { id },
    data: {
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.locality !== undefined ? { locality: input.locality } : {}),
      ...(input.zone !== undefined ? { zone: input.zone } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.genderPolicy !== undefined ? { genderPolicy: input.genderPolicy } : {}),
      ...(input.roomOptions !== undefined ? { roomOptions: input.roomOptions } : {}),
      ...(input.highlights !== undefined ? { highlights: input.highlights } : {}),
      ...(input.houseRules !== undefined ? { houseRules: input.houseRules } : {}),
      ...(input.checkInOutPolicy !== undefined ? { checkInOutPolicy: input.checkInOutPolicy } : {}),
      ...(input.depositTerms !== undefined ? { depositTerms: input.depositTerms } : {}),
      ...(input.cancellationTerms !== undefined
        ? { cancellationTerms: input.cancellationTerms }
        : {}),
      ...(input.monthlyTier !== undefined ? { monthlyTier: input.monthlyTier } : {}),
      ...(input.monthlyMin !== undefined ? { monthlyMin: input.monthlyMin } : {}),
      ...(input.monthlyMax !== undefined ? { monthlyMax: input.monthlyMax } : {}),
      ...(photos !== undefined ? { photos, thumbnail: await buildThumbnail(photos) } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.statusReason !== undefined ? { statusReason: input.statusReason } : {}),
      ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
      updatedById: req.authUser!.id,
      ...(input.amenityIds !== undefined
        ? {
            amenities: {
              set: input.amenityIds.map((amenityId) => ({ id: amenityId })),
            },
          }
        : {}),
    },
    include: propertyInclude,
  });

  res.status(200).json({ property: formatProperty(updated, true) });
});

adminPropertiesRouter.patch("/:id/archive", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const { archived } = archivePropertySchema.parse(req.body);

  const existing = await prisma.property.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Property not found");
  }

  const updated = await prisma.property.update({
    where: { id },
    data: {
      archived,
      updatedById: req.authUser!.id,
    },
    include: propertyInclude,
  });

  res.status(200).json({ property: formatProperty(updated, true) });
});
