import { asPricing } from "../schemas/quote.schema.js";
import { Role } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { summarizeInvoice } from "../services/finance.js";
import { requireAuth, requireOwnerPermission, requireRole } from "../middleware/auth.js";
import { hasPermission } from "../auth/permissions.js";
import { HttpError } from "../middleware/error.js";
import {
  buildDrilldown,
  buildSummary,
  isMetricId,
  loadSnapshot,
} from "../services/admin-dashboard.js";
import { z } from "zod";
import { todayIso } from "../utils/dates.js";

export const adminDashboardRouter = Router();
adminDashboardRouter.use(requireAuth, requireRole(Role.ADMIN, Role.COMPANY_STAFF));

adminDashboardRouter.get("/", async (_req, res) => {
  const snapshot = await loadSnapshot();
  if (_req.authUser?.role === Role.COMPANY_STAFF) {
    snapshot.ownerEnquiries = snapshot.ownerEnquiries.filter((e) => e.assignedToId === _req.authUser!.id);
  }
  const summary = buildSummary(snapshot);
  if (_req.authUser?.role !== Role.ADMIN && !hasPermission(_req.authUser!, "owner-enquiries.read")) {
    summary.metrics = summary.metrics.filter((metric) => metric.section !== "ownerEnquiries");
  }
  res.json(summary);
});

const drilldownQuery = z.object({
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional(),
});

adminDashboardRouter.get("/metrics/:metricId", async (req, res) => {
  const metricId = req.params["metricId"] ?? "";
  if (metricId.startsWith("ownerEnquiries.") && !hasPermission(req.authUser!, "owner-enquiries.read")) {
    throw new HttpError(403, "FORBIDDEN", "Insufficient permissions");
  }
  if (!isMetricId(metricId)) throw new HttpError(404, "UNKNOWN_METRIC", "Unknown dashboard metric");
  const snapshot = await loadSnapshot();
  if (req.authUser?.role === Role.COMPANY_STAFF && metricId.startsWith("ownerEnquiries.")) {
    snapshot.ownerEnquiries = snapshot.ownerEnquiries.filter((e) => e.assignedToId === req.authUser!.id);
  }
  res.json(buildDrilldown(snapshot, metricId, drilldownQuery.parse(req.query)));
});

// Owner dashboard
export const ownerDashboardRouter = Router();
ownerDashboardRouter.use(
  requireAuth,
  requireRole(Role.PROPERTY_OWNER),
  requireOwnerPermission("properties.read"),
);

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
      prisma.unit.aggregate({
        where: { propertyId: { in: propertyIds }, archived: false, isActive: true },
        _sum: { capacity: true },
      }),
      prisma.booking.findMany({
        where: {
          propertyId: { in: propertyIds },
          status: { in: ["CONFIRMED", "CHECKED_IN", "EXTENDED"] },
        },
        select: { quantity: true, checkIn: true, checkOut: true, status: true },
      }),
      prisma.booking.count({
        where: {
          propertyId: { in: propertyIds },
          status: { in: ["CONFIRMED", "EXTENDED"] },
          checkIn: today,
        },
      }),
      prisma.booking.count({
        where: { propertyId: { in: propertyIds }, status: "CHECKED_IN", checkOut: today },
      }),
      prisma.invoice.findMany({
        where: { propertyId: { in: propertyIds }, status: { not: "CANCELLED" } },
        select: { id: true, pricing: true, paidPaise: true, refundedPaise: true },
      }),
    ]);

  const capacity = totalCapacity._sum.capacity ?? 0;
  const occupied = bookings
    .filter((b) => b.checkIn <= today && b.checkOut > today)
    .reduce((s, b) => s + b.quantity, 0);
  const ownerEntries = await prisma.ledgerEntry.findMany({
    where: { invoiceId: { in: invoices.map((invoice) => invoice.id) } },
    select: { invoiceId: true, type: true, amountPaise: true, notes: true },
  });
  const ownerGrouped = new Map<string, typeof ownerEntries>();
  for (const entry of ownerEntries)
    ownerGrouped.set(entry.invoiceId, [...(ownerGrouped.get(entry.invoiceId) ?? []), entry]);
  const ownerSummaries = invoices.map((invoice) =>
    summarizeInvoice(invoice, ownerGrouped.get(invoice.id) ?? []),
  );

  // Booking and finance figures follow the owner's bookings/invoices permissions.
  const canBookings = req.authUser!.permissions.includes("bookings.read");
  const canFinance = req.authUser!.permissions.includes("invoices.read");
  res.json({
    properties: owned.length,
    units: unitCount,
    totalCapacity: capacity,
    occupiedCapacity: canBookings ? occupied : null,
    availableCapacity: canBookings ? Math.max(0, capacity - occupied) : null,
    occupancyPercent: canBookings
      ? capacity > 0
        ? Math.round((occupied / capacity) * 100)
        : 0
      : null,
    activeBookings: canBookings ? bookings.length : null,
    upcomingCheckIns: canBookings ? upcomingCheckIns : null,
    upcomingCheckOuts: canBookings ? upcomingCheckOuts : null,
    invoicedPaise: canFinance
      ? invoices.reduce((sum, invoice) => sum + (asPricing(invoice.pricing).grandTotal ?? 0), 0)
      : null,
    collectedPaise: canFinance
      ? ownerSummaries.reduce((sum, summary) => sum + summary.grossCollectedPaise, 0)
      : null,
    refundedPaise: canFinance
      ? ownerSummaries.reduce((sum, summary) => sum + summary.refundedPaise, 0)
      : null,
    outstandingPaise: canFinance
      ? ownerSummaries.reduce((sum, summary) => sum + summary.outstandingPaise, 0)
      : null,
  });
});
