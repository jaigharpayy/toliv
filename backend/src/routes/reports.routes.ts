import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { summarizeInvoice } from "../services/finance.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { objectIdSchema } from "../utils/slug.js";

export const adminReportsRouter = Router();
adminReportsRouter.use(requireAuth, requireRole(Role.ADMIN, Role.COMPANY_STAFF));

const dateRange = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  propertyId: z.string().optional(),
});

adminReportsRouter.get("/bookings", async (req, res) => {
  const { from, to, propertyId } = dateRange.parse(req.query);
  const bookings = await prisma.booking.findMany({
    where: {
      ...(from ? { checkIn: { gte: from } } : {}),
      ...(to ? { checkIn: { lte: to } } : {}),
      ...(propertyId ? { propertyId } : {}),
    },
    select: {
      id: true,
      number: true,
      propertyId: true,
      unitId: true,
      guestName: true,
      checkIn: true,
      checkOut: true,
      guests: true,
      quantity: true,
      status: true,
      pricing: true,
      createdAt: true,
    },
    orderBy: { checkIn: "asc" },
  });
  res.json({ bookings });
});

adminReportsRouter.get("/revenue", async (req, res) => {
  const { from, to, propertyId } = dateRange.parse(req.query);
  const invoices = await prisma.invoice.findMany({
    where: {
      status: { not: "CANCELLED" },
      ...(propertyId ? { propertyId } : {}),
      ...(from ? { createdAt: { gte: new Date(from) } } : {}),
      ...(to ? { createdAt: { lte: new Date(to + "T23:59:59Z") } } : {}),
    },
    select: { id: true, number: true, propertyId: true, pricing: true, paidPaise: true, refundedPaise: true, status: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  const totalInvoiced = invoices.reduce((s, i) => s + ((i.pricing as any)?.grandTotal ?? 0), 0);
  const entries = await prisma.ledgerEntry.findMany({ where: { invoiceId: { in: invoices.map((i) => i.id) } }, select: { invoiceId: true, type: true, amountPaise: true, notes: true } });
  const byInvoice = new Map<string, typeof entries>();
  for (const entry of entries) byInvoice.set(entry.invoiceId, [...(byInvoice.get(entry.invoiceId) ?? []), entry]);
  const summaries = invoices.map((invoice) => summarizeInvoice(invoice, byInvoice.get(invoice.id) ?? []));
  const totalCollected = summaries.reduce((s, i) => s + i.grossCollectedPaise, 0);
  const totalRefunded = summaries.reduce((s, i) => s + i.refundedPaise, 0);
  const outstanding = summaries.reduce((s, i) => s + i.outstandingPaise, 0);

  res.json({ invoices, totalInvoiced, totalCollected, totalRefunded, outstanding });
});

adminReportsRouter.get("/enquiries", async (req, res) => {
  const { from, to, propertyId } = dateRange.parse(req.query);
  const enquiries = await prisma.enquiry.findMany({
    where: {
      archived: false,
      ...(propertyId ? { propertyId } : {}),
      ...(from ? { createdAt: { gte: new Date(from) } } : {}),
      ...(to ? { createdAt: { lte: new Date(to + "T23:59:59Z") } } : {}),
    },
    select: {
      id: true,
      guestName: true,
      stage: true,
      channel: true,
      propertyId: true,
      assignedToId: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const byStage: Record<string, number> = {};
  const byChannel: Record<string, number> = {};
  for (const e of enquiries) {
    byStage[e.stage] = (byStage[e.stage] ?? 0) + 1;
    byChannel[e.channel] = (byChannel[e.channel] ?? 0) + 1;
  }

  res.json({ enquiries, byStage, byChannel, total: enquiries.length });
});

adminReportsRouter.get("/occupancy", async (req, res) => {
  const { from, to, propertyId } = dateRange.parse(req.query);
  const units = await prisma.unit.findMany({
    where: { archived: false, isActive: true, ...(propertyId ? { propertyId } : {}) },
    select: { id: true, propertyId: true, capacity: true, name: true },
  });

  const bookings = await prisma.booking.findMany({
    where: {
      status: { in: ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "EXTENDED"] },
      ...(from ? { checkOut: { gt: from } } : {}),
      ...(to ? { checkIn: { lte: to } } : {}),
      ...(propertyId ? { propertyId } : {}),
    },
    select: { unitId: true, checkIn: true, checkOut: true, quantity: true },
  });

  const unitMap = new Map(units.map((u) => [u.id, u]));
  const unitBookings: Record<string, number> = {};
  for (const b of bookings) {
    unitBookings[b.unitId] = (unitBookings[b.unitId] ?? 0) + b.quantity;
  }

  const rows = units.map((u) => ({
    unitId: u.id,
    unitName: u.name,
    propertyId: u.propertyId,
    capacity: u.capacity,
    reservedQuantity: unitBookings[u.id] ?? 0,
  }));

  res.json({ units: rows });
});

adminReportsRouter.get("/payments", async (req, res) => {
  const { from, to } = dateRange.parse(req.query);
  const entries = await prisma.ledgerEntry.findMany({
    where: {
      ...(from ? { createdAt: { gte: new Date(from) } } : {}),
      ...(to ? { createdAt: { lte: new Date(to + "T23:59:59Z") } } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  const payments = entries.filter((e) => e.type === "PAYMENT");
  const refunds = entries.filter((e) => e.type === "REFUND");
  res.json({
    entries,
    totalPayments: payments.reduce((s, e) => s + e.amountPaise, 0),
    totalRefunds: refunds.reduce((s, e) => s + e.amountPaise, 0),
  });
});
