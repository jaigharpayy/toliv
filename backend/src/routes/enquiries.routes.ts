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
  canTransition,
  publicEnquirySchema,
  validateEnquiryInvariants,
} from "../schemas/enquiry.schema.js";
import { authRateLimiter } from "../auth/session.js";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
import { todayIso } from "../utils/dates.js";
import { assertActiveAmenities } from "../utils/amenities.js";
import { objectIdSchema } from "../utils/slug.js";
import { withUniqueReference } from "../services/enquiry-reference.js";

const enquiryInclude = {
  property: {
    select: { id: true, name: true, locality: true, zone: true },
  },
  assignedTo: {
    select: { id: true, name: true, email: true, role: true },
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
      throw new HttpError(
        400,
        "INVALID_ASSIGNEE",
        "Assigned staff member must be an active admin or staff member",
      );
    }
  }
}

function staleEnquiry() {
  return new HttpError(
    409,
    "STALE_ENQUIRY",
    "This enquiry was changed by someone else. Reload and try again.",
  );
}

function mapWriteConflict(err: unknown): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034") {
    throw staleEnquiry();
  }
  throw err;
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
    ...(filters.assignedToId === "unassigned"
      ? { assignedToId: null }
      : filters.assignedToId
        ? { assignedToId: filters.assignedToId }
        : {}),
    ...(filters.customerId ? { customerId: filters.customerId } : {}),
    ...(filters.followUpDue ? { followUpAt: { not: null, lte: todayIso() } } : {}),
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

/** Active admins and staff an enquiry can be assigned to (names and emails only). */
adminEnquiriesRouter.get("/assignees", async (_req, res) => {
  const assignees = await prisma.user.findMany({
    where: { isActive: true, role: { in: [Role.ADMIN, Role.COMPANY_STAFF] } },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { email: "asc" },
  });
  res.status(200).json({ assignees });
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

  const enquiry = await withUniqueReference((reference) =>
    prisma.enquiry.create({
    data: {
      reference,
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
      followUpAt: input.followUpAt ?? null,
      followUpNote: input.followUpNote ?? null,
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
  }),
  );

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
      followUpAt: z.string().nullable(),
    })
    .superRefine((data, ctx) => validateEnquiryInvariants(data, ctx))
    .safeParse({
      checkIn: input.checkIn !== undefined ? input.checkIn : existing.checkIn,
      checkOut: input.checkOut !== undefined ? input.checkOut : existing.checkOut,
      propertyId: nextPropertyId,
      stage: input.stage !== undefined ? input.stage : existing.stage,
      consent: input.consent !== undefined ? input.consent : existing.consent,
      statusReason: input.statusReason !== undefined ? input.statusReason : existing.statusReason,
      followUpAt: input.followUpAt !== undefined ? input.followUpAt : (existing.followUpAt ?? null),
    });

  if (!mergedValidation.success) {
    throw mergedValidation.error;
  }

  if (input.stage !== undefined && !canTransition(existing.stage, input.stage)) {
    throw new HttpError(
      400,
      "INVALID_TRANSITION",
      `An enquiry cannot move from ${existing.stage} to ${input.stage}`,
    );
  }
  if (
    input.expectedUpdatedAt !== undefined &&
    new Date(input.expectedUpdatedAt).getTime() !== existing.updatedAt.getTime()
  ) {
    throw staleEnquiry();
  }

  await assertValidEnquiryRefs(
    input.propertyId !== undefined ? input.propertyId : null,
    input.assignedToId !== undefined ? input.assignedToId : null,
  );

  if (input.amenityIds !== undefined) {
    await assertActiveAmenities(input.amenityIds);
  }

  // Compare-and-set on updatedAt: a concurrent edit (e.g. two staff changing the stage)
  // makes the second write fail instead of silently overwriting the first.
  const enquiry = await prisma
    .$transaction(async (tx) => {
      const claimed = await tx.enquiry.updateMany({
        where: { id, updatedAt: existing.updatedAt },
        data: { updatedById: req.authUser!.id },
      });
      if (claimed.count !== 1) throw staleEnquiry();
      return tx.enquiry.update({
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
          ...(input.genderPreference !== undefined
            ? { genderPreference: input.genderPreference }
            : {}),
          ...(input.segment !== undefined ? { segment: input.segment } : {}),
          ...(input.purpose !== undefined ? { purpose: input.purpose } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.channel !== undefined ? { channel: input.channel } : {}),
          ...(input.stage !== undefined ? { stage: input.stage } : {}),
          ...(input.consent !== undefined ? { consent: input.consent } : {}),
          ...(input.statusReason !== undefined ? { statusReason: input.statusReason } : {}),
          ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId } : {}),
          ...(input.followUpAt !== undefined ? { followUpAt: input.followUpAt } : {}),
          ...(input.followUpNote !== undefined ? { followUpNote: input.followUpNote } : {}),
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
    })
    .catch(mapWriteConflict);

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

/* ------------------------------------------------------------------ */
/* Customer-facing API: public stay-request submission and own history */
/* ------------------------------------------------------------------ */

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/** Fields a customer may see about their own request: no staff notes, assignee or reasons. */
const customerEnquirySelect = {
  id: true,
  reference: true,
  preferredArea: true,
  roomOption: true,
  checkIn: true,
  checkOut: true,
  guests: true,
  budgetTotal: true,
  dailyBudget: true,
  budgetBasis: true,
  genderPreference: true,
  purpose: true,
  channel: true,
  stage: true,
  createdAt: true,
  updatedAt: true,
  property: { select: { id: true, slug: true, name: true, locality: true } },
} satisfies Prisma.EnquirySelect;

export const publicEnquiriesRouter = Router();

publicEnquiriesRouter.post(
  "/",
  authRateLimiter(30, "Too many requests. Try again later."),
  optionalAuth,
  async (req, res) => {
    const input = publicEnquirySchema.parse(req.body);
    const customerId = req.authUser?.role === Role.CUSTOMER ? req.authUser.id : null;

    // Idempotency: a retried submission returns the original record only if
    // it belongs to the same customer (or same guest phone for unauthenticated).
    const replay = await prisma.enquiry.findFirst({
      where: {
        submissionKey: input.submissionKey,
        ...(customerId ? { customerId } : { customerId: null, guestPhone: input.guestPhone }),
      },
      select: customerEnquirySelect,
    });
    if (replay) {
      res.status(200).json({ enquiry: replay, duplicate: true });
      return;
    }
    // A different user already used this key — reject without leaking their data.
    const keyTaken = await prisma.enquiry.findFirst({
      where: { submissionKey: input.submissionKey },
      select: { id: true },
    });
    if (keyTaken) {
      throw new HttpError(409, "DUPLICATE_KEY", "Submission key already used");
    }

    // Double-click / resubmit guard: the same request from the same phone moments ago.
    const recent = await prisma.enquiry.findFirst({
      where: {
        guestPhone: input.guestPhone,
        propertyId: input.propertyId ?? null,
        checkIn: input.checkIn ?? null,
        checkOut: input.checkOut ?? null,
        channel: input.channel,
        createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
      },
      select: customerEnquirySelect,
    });
    if (recent) {
      res.status(200).json({ enquiry: recent, duplicate: true });
      return;
    }

    if (input.propertyId) {
      const property = await prisma.property.findFirst({
        where: { id: input.propertyId, status: "PUBLISHED", archived: false },
        select: { id: true },
      });
      if (!property) {
        throw new HttpError(400, "INVALID_PROPERTY", "Selected property is not available");
      }
    }
    await assertActiveAmenities(input.amenityIds);

    let enquiry;
    try {
      enquiry = await withUniqueReference((reference) =>
        prisma.enquiry.create({
        data: {
          reference,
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
          stage: EnquiryStage.NEW,
          consent: ConsentStatus.RECORDED,
          customerId,
          submissionKey: input.submissionKey,
          createdById: customerId,
          ...(input.amenityIds.length > 0
            ? { amenities: { connect: input.amenityIds.map((id) => ({ id })) } }
            : {}),
        },
        select: customerEnquirySelect,
      }),
      );
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        const original = await prisma.enquiry.findFirst({
          where: {
            submissionKey: input.submissionKey,
            ...(customerId ? { customerId } : { customerId: null, guestPhone: input.guestPhone }),
          },
          select: customerEnquirySelect,
        });
        if (original) {
          res.status(200).json({ enquiry: original, duplicate: true });
          return;
        }
        throw new HttpError(409, "DUPLICATE_KEY", "Submission key already used");
      }
      throw err;
    }

    res.status(201).json({ enquiry, duplicate: false });
  },
);

publicEnquiriesRouter.get("/mine", requireAuth, requireRole(Role.CUSTOMER), async (req, res) => {
  const enquiries = await prisma.enquiry.findMany({
    where: { customerId: req.authUser!.id, archived: false },
    select: customerEnquirySelect,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  res.status(200).json({ enquiries });
});
