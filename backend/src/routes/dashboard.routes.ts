import { Role } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { summarizeInvoice } from "../services/finance.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { todayIso } from "../utils/dates.js";

export const adminDashboardRouter = Router();
adminDashboardRouter.use(requireAuth, requireRole(Role.ADMIN, Role.COMPANY_STAFF));

adminDashboardRouter.get("/", async (req, res) => {
  const today = todayIso();

  const [
    propertyCount,
    publishedCount,
    unitCount,
    totalCapacity,
    enquiryCount,
    newEnquiries,
    followUpDue,
    quoteCount,
    issuedQuotes,
    bookingCount,
    confirmedBookings,
    checkedIn,
    upcomingCheckIns,
    upcomingCheckOuts,
    cancelledBookings,
    completedBookings,
    invoiceCount,
    invoiceAgg,
    ledgerPayments,
    ledgerRefunds,
  ] = await Promise.all([
    prisma.property.count({ where: { archived: false } }),
    prisma.property.count({ where: { archived: false, status: "PUBLISHED" } }),
    prisma.unit.count({ where: { archived: false } }),
    prisma.unit.aggregate({ where: { archived: false, isActive: true }, _sum: { capacity: true } }),
    prisma.enquiry.count({ where: { archived: false } }),
    prisma.enquiry.count({ where: { archived: false, stage: "NEW" } }),
    prisma.enquiry.count({ where: { archived: false, followUpAt: { lte: today }, stage: { in: ["QUALIFIED", "QUOTE", "FOLLOW_UP"] } } }),
    prisma.quote.count(),
    prisma.quote.count({ where: { status: "ISSUED" } }),
    prisma.booking.count(),
    prisma.booking.count({ where: { status: "CONFIRMED" } }),
    prisma.booking.count({ where: { status: "CHECKED_IN" } }),
    prisma.booking.count({ where: { status: { in: ["CONFIRMED", "EXTENDED"] }, checkIn: today } }),
    prisma.booking.count({ where: { status: "CHECKED_IN", checkOut: today } }),
    prisma.booking.count({ where: { status: "CANCELLED" } }),
    prisma.booking.count({ where: { status: "CHECKED_OUT" } }),
    prisma.invoice.count({ where: { status: { not: "CANCELLED" } } }),
    prisma.invoice.aggregate({
      where: { status: { not: "CANCELLED" } },
      _sum: { paidPaise: true, refundedPaise: true },
    }),
    prisma.ledgerEntry.aggregate({ where: { type: "PAYMENT" }, _sum: { amountPaise: true } }),
    prisma.ledgerEntry.aggregate({ where: { type: "REFUND" }, _sum: { amountPaise: true } }),
  ]);

  // Compute blocked capacity from unit_blocks for today
  const blockedBlocks = await prisma.unitBlock.findMany({
    where: { archived: false, state: "BLOCKED", from: { lte: today }, to: { gt: today } },
    select: { blockedQuantity: true },
  });
  const blockedCapacity = blockedBlocks.reduce((s, b) => s + b.blockedQuantity, 0);

  // Compute reserved capacity from bookings for today
  const activeBookings = await prisma.booking.findMany({
    where: { status: { in: ["CONFIRMED", "CHECKED_IN", "EXTENDED"] }, checkIn: { lte: today }, checkOut: { gt: today } },
    select: { quantity: true },
  });
  const reservedCapacity = activeBookings.reduce((s, b) => s + b.quantity, 0);

  const capacity = totalCapacity._sum.capacity ?? 0;
  const occupied = blockedCapacity + reservedCapacity;
  const available = Math.max(0, capacity - occupied);
  const occupancy = capacity > 0 ? Math.round((occupied / capacity) * 100) : 0;

  // Invoice totals
  // Outstanding = total grand totals of non-cancelled invoices minus paid
  const allInvoices = await prisma.invoice.findMany({
    where: { status: { not: "CANCELLED" } },
    select: { id: true, pricing: true, paidPaise: true, refundedPaise: true },
  });
  const allEntries = await prisma.ledgerEntry.findMany({ where: { invoiceId: { in: allInvoices.map((invoice) => invoice.id) } }, select: { invoiceId: true, type: true, amountPaise: true, notes: true } });
  const grouped = new Map<string, typeof allEntries>();
  for (const entry of allEntries) grouped.set(entry.invoiceId, [...(grouped.get(entry.invoiceId) ?? []), entry]);
  const summaries = allInvoices.map((invoice) => summarizeInvoice(invoice, grouped.get(invoice.id) ?? []));
  const invoicedPaise = allInvoices.reduce((sum, invoice) => sum + ((invoice.pricing as any)?.grandTotal ?? 0), 0);
  const collectedPaise = summaries.reduce((sum, summary) => sum + summary.grossCollectedPaise, 0);
  const refundedPaise = summaries.reduce((sum, summary) => sum + summary.refundedPaise, 0);
  const outstandingPaise = summaries.reduce((sum, summary) => sum + summary.outstandingPaise, 0);

  res.json({
    properties: propertyCount,
    publishedProperties: publishedCount,
    units: unitCount,
    totalCapacity: capacity,
    availableCapacity: available,
    occupiedCapacity: occupied,
    blockedCapacity,
    reservedCapacity,
    occupancyPercent: occupancy,
    enquiries: enquiryCount,
    newEnquiries,
    followUpDue,
    quotes: quoteCount,
    issuedQuotes,
    bookings: bookingCount,
    confirmedBookings,
    checkedIn,
    upcomingCheckIns,
    upcomingCheckOuts,
    cancelledBookings,
    completedBookings,
    invoices: invoiceCount,
    invoicedPaise,
    collectedPaise,
    refundedPaise,
    outstandingPaise,
  });
});

// Owner dashboard
export const ownerDashboardRouter = Router();
ownerDashboardRouter.use(requireAuth, requireRole(Role.PROPERTY_OWNER));

ownerDashboardRouter.get("/", async (req, res) => {
  const today = todayIso();
  const owned = await prisma.property.findMany({
    where: { ownerId: req.authUser!.id, archived: false },
    select: { id: true },
  });
  const propertyIds = owned.map((p) => p.id);

  const [unitCount, totalCapacity, bookings, upcomingCheckIns, upcomingCheckOuts, invoices] =
    await Promise.all([
      prisma.unit.count({ where: { propertyId: { in: propertyIds }, archived: false } }),
      prisma.unit.aggregate({ where: { propertyId: { in: propertyIds }, archived: false, isActive: true }, _sum: { capacity: true } }),
      prisma.booking.findMany({
        where: { propertyId: { in: propertyIds }, status: { in: ["CONFIRMED", "CHECKED_IN", "EXTENDED"] } },
        select: { quantity: true, checkIn: true, checkOut: true, status: true },
      }),
      prisma.booking.count({ where: { propertyId: { in: propertyIds }, status: { in: ["CONFIRMED", "EXTENDED"] }, checkIn: today } }),
      prisma.booking.count({ where: { propertyId: { in: propertyIds }, status: "CHECKED_IN", checkOut: today } }),
      prisma.invoice.findMany({ where: { propertyId: { in: propertyIds }, status: { not: "CANCELLED" } }, select: { id: true, pricing: true, paidPaise: true, refundedPaise: true } }),
    ]);

  const capacity = totalCapacity._sum.capacity ?? 0;
  const occupied = bookings
    .filter((b) => b.checkIn <= today && b.checkOut > today)
    .reduce((s, b) => s + b.quantity, 0);
  const ownerEntries = await prisma.ledgerEntry.findMany({ where: { invoiceId: { in: invoices.map((invoice) => invoice.id) } }, select: { invoiceId: true, type: true, amountPaise: true, notes: true } });
  const ownerGrouped = new Map<string, typeof ownerEntries>();
  for (const entry of ownerEntries) ownerGrouped.set(entry.invoiceId, [...(ownerGrouped.get(entry.invoiceId) ?? []), entry]);
  const ownerSummaries = invoices.map((invoice) => summarizeInvoice(invoice, ownerGrouped.get(invoice.id) ?? []));

  res.json({
    properties: owned.length,
    units: unitCount,
    totalCapacity: capacity,
    occupiedCapacity: occupied,
    availableCapacity: Math.max(0, capacity - occupied),
    occupancyPercent: capacity > 0 ? Math.round((occupied / capacity) * 100) : 0,
    activeBookings: bookings.length,
    upcomingCheckIns,
    upcomingCheckOuts,
    invoicedPaise: invoices.reduce((sum, invoice) => sum + ((invoice.pricing as any)?.grandTotal ?? 0), 0),
    collectedPaise: ownerSummaries.reduce((sum, summary) => sum + summary.grossCollectedPaise, 0),
    refundedPaise: ownerSummaries.reduce((sum, summary) => sum + summary.refundedPaise, 0),
    outstandingPaise: ownerSummaries.reduce((sum, summary) => sum + summary.outstandingPaise, 0),
  });
});
