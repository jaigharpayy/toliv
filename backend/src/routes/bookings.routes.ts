import { asPricing } from "../schemas/quote.schema.js";
import { BookingStatus, EnquiryStage, Role } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db/prisma.js";
import {
  requireOperations,
  requireAuth,
  requireOwnerPermission,
  requireRole,
} from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  confirmBookingSchema,
  extendBookingSchema,
  cancelBookingSchema,
  canTransitionBooking,
} from "../schemas/booking.schema.js";
import { assertRangeFits, withUnitLock } from "../services/inventory.js";
import { nextNumber } from "../services/sequences.js";
import { nightsBetween } from "../utils/dates.js";
import { objectIdSchema } from "../utils/slug.js";

const bookingSelect = {
  id: true,
  number: true,
  quoteId: true,
  enquiryId: true,
  customerId: true,
  propertyId: true,
  unitId: true,
  guestName: true,
  guestPhone: true,
  checkIn: true,
  checkOut: true,
  guests: true,
  quantity: true,
  pricing: true,
  status: true,
  statusReason: true,
  checkedInAt: true,
  checkedOutAt: true,
  cancelledAt: true,
  originalCheckOut: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const adminBookingsRouter = Router();
adminBookingsRouter.use(...requireOperations("bookings"));

adminBookingsRouter.get("/", async (req, res) => {
  const propertyId =
    typeof req.query["propertyId"] === "string"
      ? objectIdSchema.parse(req.query["propertyId"])
      : undefined;
  const status =
    typeof req.query["status"] === "string" ? (req.query["status"] as BookingStatus) : undefined;

  const bookings = await prisma.booking.findMany({
    where: {
      ...(propertyId ? { propertyId } : {}),
      ...(status ? { status } : {}),
    },
    select: bookingSelect,
    orderBy: { createdAt: "desc" },
  });
  const enriched = await Promise.all(
    bookings.map(async (booking) => {
      const [property, unit] = await Promise.all([
        prisma.property.findUnique({ where: { id: booking.propertyId }, select: { name: true } }),
        prisma.unit.findUnique({
          where: { id: booking.unitId },
          select: { name: true, roomOption: true },
        }),
      ]);
      return {
        ...booking,
        propertyName: property?.name ?? "Property unavailable",
        unitName: unit?.name ?? "Room unavailable",
        accommodation: unit?.roomOption ?? null,
      };
    }),
  );
  res.json({ bookings: enriched });
});

adminBookingsRouter.get("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const booking = await prisma.booking.findUnique({ where: { id }, select: bookingSelect });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found");
  res.json({ booking });
});

adminBookingsRouter.post("/confirm", async (req, res) => {
  const { quoteId } = confirmBookingSchema.parse(req.body);

  const quote = await prisma.quote.findUnique({ where: { id: quoteId } });
  if (!quote) throw new HttpError(404, "NOT_FOUND", "Quotation not found");
  if (quote.status !== "ACCEPTED") {
    throw new HttpError(
      409,
      "NOT_ACCEPTED",
      "Only accepted quotations can be confirmed as bookings",
    );
  }
  if (
    quote.statusReason !== "CUSTOMER_ACCEPTED" &&
    !(
      quote.customerId != null &&
      quote.updatedById === quote.customerId &&
      quote.acceptedAt != null
    )
  ) {
    throw new HttpError(
      409,
      "CUSTOMER_ACCEPTANCE_UNVERIFIED",
      "Customer acceptance must be verified before booking confirmation",
    );
  }

  // Same validity rule as the eligible-quotation list (validUntil on or after today).
  if (quote.validUntil < new Date().toISOString().slice(0, 10)) {
    throw new HttpError(409, "QUOTE_EXPIRED", "This quotation has expired and cannot be confirmed");
  }

  const existing = await prisma.booking.findFirst({ where: { quoteId } });
  if (existing)
    throw new HttpError(409, "ALREADY_BOOKED", "A booking already exists for this quotation");

  const enquiry = await prisma.enquiry.findUnique({
    where: { id: quote.enquiryId },
    select: { id: true, guestName: true, guestPhone: true },
  });
  if (!enquiry) throw new HttpError(400, "INVALID_ENQUIRY", "Linked enquiry not found");

  const booking = await withUnitLock(quote.unitId, async (tx, unit) => {
    if (unit.archived) throw new HttpError(400, "UNIT_ARCHIVED", "Unit is archived");

    // The preflight check above is only a fast failure. The authoritative check
    // must run after the unit lock so simultaneous confirmations of one quote
    // cannot both create bookings.
    const bookingForQuote = await tx.booking.findFirst({
      where: { quoteId },
      select: { id: true },
    });
    if (bookingForQuote) {
      throw new HttpError(409, "ALREADY_BOOKED", "A booking already exists for this quotation");
    }

    await assertRangeFits(tx, unit, {
      from: quote.checkIn,
      to: quote.checkOut,
      blockedQuantity: quote.quantity,
    });

    const number = await nextNumber("BK");
    const bk = await tx.booking.create({
      data: {
        number,
        quoteId,
        enquiryId: quote.enquiryId,
        customerId: quote.customerId ?? undefined,
        propertyId: quote.propertyId,
        unitId: quote.unitId,
        guestName: enquiry.guestName,
        guestPhone: enquiry.guestPhone,
        checkIn: quote.checkIn,
        checkOut: quote.checkOut,
        guests: quote.guests,
        quantity: quote.quantity,
        pricing: asPricing(quote.pricing),
        createdById: req.authUser!.id,
      },
      select: bookingSelect,
    });

    await tx.enquiry.update({
      where: { id: quote.enquiryId },
      data: { stage: EnquiryStage.CONFIRMED, updatedById: req.authUser!.id },
    });

    return bk;
  });

  res.status(201).json({ booking });
});

adminBookingsRouter.post("/:id/check-in", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: { status: true, enquiryId: true },
  });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found");
  if (!canTransitionBooking(booking.status, "CHECKED_IN")) {
    throw new HttpError(409, "INVALID_TRANSITION", `Cannot check in from ${booking.status}`);
  }

  const updated = await prisma.booking.update({
    where: { id },
    data: { status: "CHECKED_IN", checkedInAt: new Date(), updatedById: req.authUser!.id },
    select: bookingSelect,
  });

  await prisma.enquiry.update({
    where: { id: booking.enquiryId },
    data: { stage: EnquiryStage.CHECKED_IN, updatedById: req.authUser!.id },
  });

  res.json({ booking: updated });
});

adminBookingsRouter.post("/:id/check-out", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: { status: true, enquiryId: true },
  });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found");
  if (!canTransitionBooking(booking.status, "CHECKED_OUT")) {
    throw new HttpError(409, "INVALID_TRANSITION", `Cannot check out from ${booking.status}`);
  }

  const updated = await prisma.booking.update({
    where: { id },
    data: { status: "CHECKED_OUT", checkedOutAt: new Date(), updatedById: req.authUser!.id },
    select: bookingSelect,
  });

  await prisma.enquiry.update({
    where: { id: booking.enquiryId },
    data: { stage: EnquiryStage.CHECKED_OUT, updatedById: req.authUser!.id },
  });

  res.json({ booking: updated });
});

adminBookingsRouter.post("/:id/cancel", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const { reason, expectedUpdatedAt } = cancelBookingSchema.parse(req.body);

  const booking = await prisma.booking.findUnique({ where: { id } });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found");
  if (!canTransitionBooking(booking.status, "CANCELLED")) {
    throw new HttpError(409, "INVALID_TRANSITION", `Cannot cancel from ${booking.status}`);
  }
  if (booking.updatedAt.toISOString() !== expectedUpdatedAt) {
    throw new HttpError(409, "STALE", "Booking was modified. Reload and try again.");
  }

  const updated = await prisma.booking.update({
    where: { id },
    data: {
      status: "CANCELLED",
      statusReason: reason,
      cancelledAt: new Date(),
      updatedById: req.authUser!.id,
    },
    select: bookingSelect,
  });

  await prisma.enquiry.update({
    where: { id: booking.enquiryId },
    data: {
      stage: EnquiryStage.LOST,
      statusReason: `Booking cancelled: ${reason}`,
      updatedById: req.authUser!.id,
    },
  });

  res.json({ booking: updated });
});

adminBookingsRouter.post("/:id/extend", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const { newCheckOut, expectedUpdatedAt } = extendBookingSchema.parse(req.body);

  const booking = await prisma.booking.findUnique({ where: { id } });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found");
  if (
    booking.status !== "CONFIRMED" &&
    booking.status !== "CHECKED_IN" &&
    booking.status !== "EXTENDED"
  ) {
    throw new HttpError(409, "INVALID_STATUS", "Booking cannot be extended in its current state");
  }
  if (booking.updatedAt.toISOString() !== expectedUpdatedAt) {
    throw new HttpError(409, "STALE", "Booking was modified. Reload and try again.");
  }
  if (newCheckOut <= booking.checkOut) {
    throw new HttpError(400, "INVALID_DATE", "New check-out must be after the current check-out");
  }

  const updated = await withUnitLock(booking.unitId, async (tx, unit) => {
    await assertRangeFits(tx, unit, {
      from: booking.checkOut,
      to: newCheckOut,
      blockedQuantity: booking.quantity,
    });

    const extraNights = nightsBetween(booking.checkOut, newCheckOut);
    const nightlyPaise = asPricing(booking.pricing).nightlyPaise ?? 0;
    const extraRent = nightlyPaise * extraNights * booking.quantity;
    const oldPricing = asPricing(booking.pricing);

    return tx.booking.update({
      where: { id },
      data: {
        checkOut: newCheckOut,
        originalCheckOut: booking.originalCheckOut ?? booking.checkOut,
        status: "EXTENDED",
        pricing: {
          ...oldPricing,
          nights: oldPricing.nights + extraNights,
          rentPaise: oldPricing.rentPaise + extraRent,
          netPaise: oldPricing.netPaise + extraRent,
          totalPaise: oldPricing.totalPaise + extraRent,
          grandTotal: oldPricing.grandTotal + extraRent,
        },
        updatedById: req.authUser!.id,
      },
      select: bookingSelect,
    });
  });

  res.json({ booking: updated });
});

// --- Customer routes ---
export const customerBookingsRouter = Router();
customerBookingsRouter.use(requireAuth, requireRole(Role.CUSTOMER));

customerBookingsRouter.get("/", async (req, res) => {
  const bookings = await prisma.booking.findMany({
    where: { customerId: req.authUser!.id },
    select: bookingSelect,
    orderBy: { createdAt: "desc" },
  });
  res.json({ bookings });
});

customerBookingsRouter.get("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const booking = await prisma.booking.findFirst({
    where: { id, customerId: req.authUser!.id },
    select: bookingSelect,
  });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found");
  res.json({ booking });
});

// --- Owner routes ---
export const ownerBookingsRouter = Router();
ownerBookingsRouter.use(
  requireAuth,
  requireRole(Role.PROPERTY_OWNER),
  requireOwnerPermission("bookings.read"),
);

ownerBookingsRouter.get("/", async (req, res) => {
  const owned = await prisma.property.findMany({
    where: { ownerId: req.authUser!.id, archived: false },
    select: { id: true },
  });
  const propertyIds = owned.map((p) => p.id);
  const bookings = await prisma.booking.findMany({
    where: { propertyId: { in: propertyIds } },
    select: bookingSelect,
    orderBy: { createdAt: "desc" },
  });
  res.json({ bookings });
});
