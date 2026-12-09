import { ConsentStatus, EnquiryStage, Prisma, Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireOperations } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  archiveEnquirySchema,
  createEnquirySchema,
  enquiryQuerySchema,
  updateEnquirySchema,
  validateEnquiryInvariants,
} from "../schemas/enquiry.schema.js";
import { assertActiveAmenities } from "../utils/amenities.js";
import { objectIdSchema } from "../utils/slug.js";

const enquiryInclude = {
  property: {
    select: { id: true, name: true, locality: true, zone: true },
  },
  assignedTo: {
    select: { id: true, email: true, role: true },
  },
  amenities: {
    select: { id: true, name: true, isActive: true },
  },
} satisfies Prisma.EnquiryInclude;

async function assertValidEnquiryRefs(
  propertyId: string | null | undefined,
  assignedToId: string | null | undefined,
) {
  if (propertyId) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      select: { id: true, archived: true },
    });
    if (!property || property.archived) {
      throw new HttpError(400, "INVALID_PROPERTY", "Selected property is invalid or archived");
    }
  }

  if (assignedToId) {
    const assignee = await prisma.user.findUnique({
      where: { id: assignedToId },
      select: { id: true, isActive: true, role: true },
    });
    if (
      !assignee ||
      !assignee.isActive ||
      (assignee.role !== Role.ADMIN && assignee.role !== Role.COMPANY_STAFF)
    ) {
      throw new HttpError(400, "INVALID_ASSIGNEE", "Assigned staff member must be an active admin or staff member");
    }
  }
}

export const adminEnquiriesRouter = Router();
adminEnquiriesRouter.use(...requireOperations("enquiries"));

adminEnquiriesRouter.get("/", async (req, res) => {
  const filters = enquiryQuerySchema.parse(req.query);

  const where: Prisma.EnquiryWhereInput = {
    ...(filters.includeArchived ? {} : { archived: false }),
    ...(filters.stage ? { stage: filters.stage } : {}),
    ...(filters.channel ? { channel: filters.channel } : {}),
    ...(filters.propertyId ? { propertyId: filters.propertyId } : {}),
    ...(filters.assignedToId ? { assignedToId: filters.assignedToId } : {}),
    ...(filters.q
      ? {
          OR: [
            { guestName: { contains: filters.q, mode: "insensitive" } },
            { guestPhone: { contains: filters.q, mode: "insensitive" } },
            { guestEmail: { contains: filters.q, mode: "insensitive" } },
            { preferredArea: { contains: filters.q, mode: "insensitive" } },
            { purpose: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const enquiries = await prisma.enquiry.findMany({
    where,
    include: enquiryInclude,
    orderBy: { updatedAt: "desc" },
  });

  res.status(200).json({ enquiries });
});

adminEnquiriesRouter.get("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const enquiry = await prisma.enquiry.findUnique({
    where: { id },
    include: enquiryInclude,
  });

  if (!enquiry) {
    throw new HttpError(404, "NOT_FOUND", "Enquiry not found");
  }

  res.status(200).json({ enquiry });
});

adminEnquiriesRouter.post("/", async (req, res) => {
  const input = createEnquirySchema.parse(req.body);

  await assertValidEnquiryRefs(input.propertyId, input.assignedToId);
  await assertActiveAmenities(input.amenityIds);

  const enquiry = await prisma.enquiry.create({
    data: {
      guestName: input.guestName,
      guestPhone: input.guestPhone,
      guestEmail: input.guestEmail ?? null,
      propertyId: input.propertyId ?? null,
      preferredArea: input.preferredArea ?? null,
      roomOption: input.roomOption ?? null,
      checkIn: input.checkIn ?? null,
      checkOut: input.checkOut ?? null,
      guests: input.guests,
      budgetTotal: input.budgetTotal ?? null,
      dailyBudget: input.dailyBudget ?? null,
      budgetBasis: input.budgetBasis ?? null,
      genderPreference: input.genderPreference ?? null,
      segment: input.segment ?? null,
      purpose: input.purpose ?? null,
      notes: input.notes ?? null,
      channel: input.channel,
      stage: input.stage,
      consent: input.consent,
      statusReason: input.statusReason ?? null,
      assignedToId: input.assignedToId ?? null,
      createdById: req.authUser!.id,
      ...(input.amenityIds.length > 0
        ? {
            amenities: {
              connect: input.amenityIds.map((id) => ({ id })),
            },
          }
        : {}),
    },
    include: enquiryInclude,
  });

  res.status(201).json({ enquiry });
});

adminEnquiriesRouter.patch("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const input = updateEnquirySchema.parse(req.body);

  const existing = await prisma.enquiry.findUnique({ where: { id } });
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Enquiry not found");
  }

  const nextPropertyId = input.propertyId !== undefined ? input.propertyId : existing.propertyId;
  const nextAssignedToId =
    input.assignedToId !== undefined ? input.assignedToId : existing.assignedToId;

  const mergedValidation = z
    .object({
      checkIn: z.string().nullable(),
      checkOut: z.string().nullable(),
      propertyId: z.string().nullable(),
      stage: z.nativeEnum(EnquiryStage),
      consent: z.nativeEnum(ConsentStatus),
      statusReason: z.string().nullable(),
    })
    .superRefine((data, ctx) => validateEnquiryInvariants(data, ctx))
    .safeParse({
      checkIn: input.checkIn !== undefined ? input.checkIn : existing.checkIn,
      checkOut: input.checkOut !== undefined ? input.checkOut : existing.checkOut,
      propertyId: nextPropertyId,
      stage: input.stage !== undefined ? input.stage : existing.stage,
      consent: input.consent !== undefined ? input.consent : existing.consent,
      statusReason: input.statusReason !== undefined ? input.statusReason : existing.statusReason,
    });

  if (!mergedValidation.success) {
    throw mergedValidation.error;
  }

  await assertValidEnquiryRefs(
    input.propertyId !== undefined ? input.propertyId : null,
    input.assignedToId !== undefined ? input.assignedToId : null,
  );

  if (input.amenityIds !== undefined) {
    await assertActiveAmenities(input.amenityIds);
  }

  const enquiry = await prisma.enquiry.update({
    where: { id },
    data: {
      ...(input.guestName !== undefined ? { guestName: input.guestName } : {}),
      ...(input.guestPhone !== undefined ? { guestPhone: input.guestPhone } : {}),
      ...(input.guestEmail !== undefined ? { guestEmail: input.guestEmail } : {}),
      ...(input.propertyId !== undefined ? { propertyId: input.propertyId } : {}),
      ...(input.preferredArea !== undefined ? { preferredArea: input.preferredArea } : {}),
      ...(input.roomOption !== undefined ? { roomOption: input.roomOption } : {}),
      ...(input.checkIn !== undefined ? { checkIn: input.checkIn } : {}),
      ...(input.checkOut !== undefined ? { checkOut: input.checkOut } : {}),
      ...(input.guests !== undefined ? { guests: input.guests } : {}),
      ...(input.budgetTotal !== undefined ? { budgetTotal: input.budgetTotal } : {}),
      ...(input.dailyBudget !== undefined ? { dailyBudget: input.dailyBudget } : {}),
      ...(input.budgetBasis !== undefined ? { budgetBasis: input.budgetBasis } : {}),
      ...(input.genderPreference !== undefined ? { genderPreference: input.genderPreference } : {}),
      ...(input.segment !== undefined ? { segment: input.segment } : {}),
      ...(input.purpose !== undefined ? { purpose: input.purpose } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.channel !== undefined ? { channel: input.channel } : {}),
      ...(input.stage !== undefined ? { stage: input.stage } : {}),
      ...(input.consent !== undefined ? { consent: input.consent } : {}),
      ...(input.statusReason !== undefined ? { statusReason: input.statusReason } : {}),
      ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId } : {}),
      updatedById: req.authUser!.id,
      ...(input.amenityIds !== undefined
        ? {
            amenities: {
              set: input.amenityIds.map((amenityId) => ({ id: amenityId })),
            },
          }
        : {}),
    },
    include: enquiryInclude,
  });

  res.status(200).json({ enquiry });
});

adminEnquiriesRouter.patch("/:id/archive", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const { archived } = archiveEnquirySchema.parse(req.body);

  const existing = await prisma.enquiry.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Enquiry not found");
  }

  const enquiry = await prisma.enquiry.update({
    where: { id },
    data: {
      archived,
      updatedById: req.authUser!.id,
    },
    include: enquiryInclude,
  });

  res.status(200).json({ enquiry });
});
