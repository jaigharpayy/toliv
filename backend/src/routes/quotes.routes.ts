import { QuoteStatus, Prisma, Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireOperations, requireAuth, requireRole } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  createQuoteSchema,
  updateQuoteSchema,
  canTransitionQuote,
} from "../schemas/quote.schema.js";
import { nextNumber } from "../services/sequences.js";
import { objectIdSchema } from "../utils/slug.js";

const quoteInclude = {
  select: {
    id: true,
    number: true,
    enquiryId: true,
    customerId: true,
    propertyId: true,
    unitId: true,
    checkIn: true,
    checkOut: true,
    guests: true,
    quantity: true,
    pricing: true,
    terms: true,
    validUntil: true,
    status: true,
    statusReason: true,
    previousId: true,
    version: true,
    issuedAt: true,
    acceptedAt: true,
    updatedById: true,
    createdById: true,
    createdAt: true,
    updatedAt: true,
  },
} as const;

// --- Admin/Staff routes ---
export const adminQuotesRouter = Router();
adminQuotesRouter.use(...requireOperations("quotes"));

adminQuotesRouter.get("/", async (req, res) => {
  const enquiryId =
    typeof req.query["enquiryId"] === "string"
      ? objectIdSchema.parse(req.query["enquiryId"])
      : undefined;
  const status =
    typeof req.query["status"] === "string" ? (req.query["status"] as QuoteStatus) : undefined;
  const propertyId =
    typeof req.query["propertyId"] === "string"
      ? objectIdSchema.parse(req.query["propertyId"])
      : undefined;

  const quotes = await prisma.quote.findMany({
    where: {
      ...(enquiryId ? { enquiryId } : {}),
      ...(status ? { status } : {}),
      ...(propertyId ? { propertyId } : {}),
      ...(status === "ACCEPTED"
        ? { validUntil: { gte: new Date().toISOString().slice(0, 10) } }
        : {}),
    },
    ...quoteInclude,
    orderBy: { createdAt: "desc" },
  });
  const bookedQuoteIds = new Set(
    (status === "ACCEPTED"
      ? await prisma.booking.findMany({
          where: { quoteId: { in: quotes.map((quote) => quote.id) } },
          select: { quoteId: true },
        })
      : []
    ).map((booking) => booking.quoteId),
  );
  // Staff/Admin must see every matching lifecycle state, including DRAFT and ISSUED.
  // Only the booking selector's ACCEPTED query applies consent and unused-booking filters.
  const visibleQuotes =
    status === "ACCEPTED"
      ? quotes.filter(
          (quote) => !bookedQuoteIds.has(quote.id) && quote.statusReason === "CUSTOMER_ACCEPTED",
        )
      : quotes;
  const enriched = await Promise.all(
    visibleQuotes.map(async (quote) => {
      const [property, unit, customer] = await Promise.all([
        prisma.property.findUnique({ where: { id: quote.propertyId }, select: { name: true } }),
        prisma.unit.findUnique({
          where: { id: quote.unitId },
          select: { name: true, roomOption: true },
        }),
        quote.customerId
          ? prisma.user.findUnique({
              where: { id: quote.customerId },
              select: { name: true, email: true, phone: true },
            })
          : null,
      ]);
      return {
        ...quote,
        customerName: customer?.name ?? "Customer unavailable",
        customerEmail: customer?.email ?? null,
        customerPhone: customer?.phone ?? null,
        propertyName: property?.name ?? "Property unavailable",
        unitName: unit?.name ?? "Room unavailable",
        accommodation: unit?.roomOption ?? null,
      };
    }),
  );
  res.json({ quotes: enriched });
});

adminQuotesRouter.get("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const quote = await prisma.quote.findUnique({ where: { id }, ...quoteInclude });
  if (!quote) throw new HttpError(404, "NOT_FOUND", "Quotation not found");
  const [property, unit] = await Promise.all([
    prisma.property.findUnique({ where: { id: quote.propertyId }, select: { name: true } }),
    prisma.unit.findUnique({
      where: { id: quote.unitId },
      select: { name: true, roomOption: true },
    }),
  ]);
  res.json({
    quote: {
      ...quote,
      propertyName: property?.name ?? "Property unavailable",
      unitName: unit?.name ?? "Room unavailable",
      accommodation: unit?.roomOption ?? null,
    },
  });
});

adminQuotesRouter.post("/", async (req, res) => {
  const input = createQuoteSchema.parse(req.body);

  const [enquiry, unit] = await Promise.all([
    prisma.enquiry.findUnique({
      where: { id: input.enquiryId },
      select: { id: true, customerId: true },
    }),
    prisma.unit.findUnique({
      where: { id: input.unitId },
      select: { id: true, propertyId: true, archived: true, isActive: true },
    }),
  ]);
  if (!enquiry) throw new HttpError(400, "INVALID_ENQUIRY", "Enquiry not found");
  if (!unit || unit.archived)
    throw new HttpError(400, "INVALID_UNIT", "Unit not found or archived");
  if (unit.propertyId !== input.propertyId) {
    throw new HttpError(
      400,
      "UNIT_PROPERTY_MISMATCH",
      "Unit does not belong to the specified property",
    );
  }

  let version = 1;
  if (input.previousId) {
    const prev = await prisma.quote.findUnique({
      where: { id: input.previousId },
      select: { version: true, status: true },
    });
    if (!prev) throw new HttpError(400, "INVALID_PREVIOUS", "Previous quotation not found");
    version = prev.version + 1;
    if (prev.status === "ISSUED") {
      await prisma.quote.update({
        where: { id: input.previousId },
        data: { status: "SUPERSEDED" },
      });
    }
  }

  const number = await nextNumber("QT");
  const quote = await prisma.quote.create({
    data: {
      number,
      enquiryId: input.enquiryId,
      customerId: input.customerId ?? enquiry.customerId ?? undefined,
      propertyId: input.propertyId,
      unitId: input.unitId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      guests: input.guests,
      quantity: input.quantity,
      pricing: input.pricing,
      terms: input.terms ?? undefined,
      validUntil: input.validUntil,
      previousId: input.previousId ?? undefined,
      version,
      createdById: req.authUser!.id,
    },
    ...quoteInclude,
  });
  res.status(201).json({ quote });
});

adminQuotesRouter.patch("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const input = updateQuoteSchema.parse(req.body);

  const existing = await prisma.quote.findUnique({ where: { id }, select: { status: true } });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Quotation not found");
  if (existing.status !== "DRAFT") {
    throw new HttpError(409, "NOT_DRAFT", "Only draft quotations can be edited");
  }

  const quote = await prisma.quote.update({
    where: { id },
    data: {
      ...(input.pricing ? { pricing: input.pricing } : {}),
      ...(input.terms !== undefined ? { terms: input.terms } : {}),
      ...(input.validUntil ? { validUntil: input.validUntil } : {}),
      ...(input.guests ? { guests: input.guests } : {}),
      ...(input.quantity ? { quantity: input.quantity } : {}),
      ...(input.checkIn ? { checkIn: input.checkIn } : {}),
      ...(input.checkOut ? { checkOut: input.checkOut } : {}),
      updatedById: req.authUser!.id,
    },
    ...quoteInclude,
  });
  res.json({ quote });
});

adminQuotesRouter.post("/:id/transition", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const { status, reason } = z
    .object({ status: z.string(), reason: z.string().max(500).optional() })
    .parse(req.body);
  if (status === "ACCEPTED" || status === "REJECTED") {
    throw new HttpError(
      403,
      "CUSTOMER_DECISION_REQUIRED",
      "Only the quotation customer can accept or reject an issued quotation",
    );
  }

  const existing = await prisma.quote.findUnique({
    where: { id },
    select: { status: true, validUntil: true },
  });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Quotation not found");
  if (!canTransitionQuote(existing.status, status)) {
    throw new HttpError(
      409,
      "INVALID_TRANSITION",
      `Cannot transition from ${existing.status} to ${status}`,
    );
  }

  if (status === "ACCEPTED" && existing.validUntil < new Date().toISOString().slice(0, 10)) {
    throw new HttpError(409, "EXPIRED", "This quotation has expired and cannot be accepted");
  }

  const data: Record<string, unknown> = {
    status,
    updatedById: req.authUser!.id,
  };
  if (reason) data["statusReason"] = reason;
  if (status === "ISSUED") data["issuedAt"] = new Date();
  if (status === "ACCEPTED") data["acceptedAt"] = new Date();

  const quote = await prisma.quote.update({ where: { id }, data, ...quoteInclude });
  res.json({ quote });
});

// --- Customer routes ---
export const customerQuotesRouter = Router();
customerQuotesRouter.use(requireAuth, requireRole(Role.CUSTOMER));

customerQuotesRouter.get("/", async (req, res) => {
  const quotes = await prisma.quote.findMany({
    where: { customerId: req.authUser!.id, status: { not: "DRAFT" } },
    ...quoteInclude,
    orderBy: { createdAt: "desc" },
  });
  const enriched = await Promise.all(
    quotes.map(async (quote) => {
      const [property, unit, enquiry] = await Promise.all([
        prisma.property.findUnique({ where: { id: quote.propertyId }, select: { name: true } }),
        prisma.unit.findUnique({
          where: { id: quote.unitId },
          select: { name: true, roomOption: true },
        }),
        prisma.enquiry.findUnique({ where: { id: quote.enquiryId }, select: { guestName: true } }),
      ]);
      return {
        ...quote,
        propertyName: property?.name ?? "Property unavailable",
        unitName: unit?.name ?? "Room unavailable",
        accommodation: unit?.roomOption ?? null,
        customerName: enquiry?.guestName ?? "Customer unavailable",
      };
    }),
  );
  res.json({ quotes: enriched });
});

customerQuotesRouter.get("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const quote = await prisma.quote.findFirst({
    where: { id, customerId: req.authUser!.id },
    ...quoteInclude,
  });
  if (!quote) throw new HttpError(404, "NOT_FOUND", "Quotation not found");
  res.json({ quote });
});

customerQuotesRouter.post("/:id/transition", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const { status, reason } = z
    .object({ status: z.enum(["ACCEPTED", "REJECTED"]), reason: z.string().max(500).optional() })
    .parse(req.body);
  const existing = await prisma.quote.findFirst({
    where: { id, customerId: req.authUser!.id },
    select: { status: true, validUntil: true },
  });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Quotation not found");
  if (existing.status !== "ISSUED")
    throw new HttpError(
      409,
      "INVALID_TRANSITION",
      "Only issued quotations can be accepted or rejected",
    );
  if (status === "ACCEPTED" && existing.validUntil < new Date().toISOString().slice(0, 10))
    throw new HttpError(409, "EXPIRED", "This quotation has expired");
  const quote = await prisma.quote.update({
    where: { id },
    data: {
      status,
      statusReason: status === "ACCEPTED" ? "CUSTOMER_ACCEPTED" : (reason ?? "CUSTOMER_REJECTED"),
      ...(status === "ACCEPTED" ? { acceptedAt: new Date() } : {}),
      updatedById: req.authUser!.id,
    },
    ...quoteInclude,
  });
  res.json({ quote });
});
